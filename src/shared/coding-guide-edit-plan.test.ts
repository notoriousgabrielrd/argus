import { describe, expect, it } from 'vitest'
import { CodingGuideSchema } from './coding-guide'
import {
  applyCodingGuideEditPlan,
  codingGuideOffsetToPosition,
  planCodingGuideEdit,
  planCodingGuideLineEdit
} from './coding-guide-edit-plan'

describe('planCodingGuideEdit', () => {
  it('types a whole new file, and refuses to create over an existing one', () => {
    expect(planCodingGuideEdit(null, { kind: 'create', text: 'a\n' })).toEqual({
      ok: true,
      plan: { offset: 0, deleteLength: 0, insertText: 'a\n' }
    })
    expect(planCodingGuideEdit('', { kind: 'create', text: 'a' })).toEqual({
      ok: false,
      reason: 'file-exists'
    })
  })

  it('types only what changes when the agent repeats the anchor', () => {
    const content = 'function a() {\n  return 1\n}\n'
    const result = planCodingGuideEdit(content, {
      kind: 'edit',
      oldText: '  return 1\n}',
      newText: '  const b = 2\n  return 1\n}'
    })
    expect(result).toEqual({
      ok: true,
      plan: { offset: 17, deleteLength: 0, insertText: 'const b = 2\n  ' }
    })
    expect(result.ok && applyCodingGuideEditPlan(content, result.plan)).toBe(
      'function a() {\n  const b = 2\n  return 1\n}\n'
    )
  })

  it('replaces the differing middle and handles overlapping repeats', () => {
    const replaced = planCodingGuideEdit('x = 10;', { kind: 'edit', oldText: '10', newText: '20' })
    expect(replaced).toEqual({ ok: true, plan: { offset: 4, deleteLength: 1, insertText: '2' } })
    const grown = planCodingGuideEdit('aa', { kind: 'edit', oldText: 'aa', newText: 'aaa' })
    expect(grown.ok && applyCodingGuideEditPlan('aa', grown.plan)).toBe('aaa')
    const removed = planCodingGuideEdit('a b c', { kind: 'edit', oldText: ' b', newText: '' })
    expect(removed.ok && applyCodingGuideEditPlan('a b c', removed.plan)).toBe('a c')
  })

  it('reports a stale script instead of guessing', () => {
    const edit = { kind: 'edit', oldText: 'x', newText: 'y' } as const
    expect(planCodingGuideEdit(null, edit)).toEqual({ ok: false, reason: 'file-missing' })
    expect(planCodingGuideEdit('abc', edit)).toEqual({ ok: false, reason: 'not-found' })
    expect(planCodingGuideEdit('x x', edit)).toEqual({ ok: false, reason: 'ambiguous' })
  })
})

describe('codingGuideOffsetToPosition', () => {
  it('maps offsets to 1-based line and column, with a line break belonging to its own line', () => {
    const text = 'ab\ncd\n'
    expect(codingGuideOffsetToPosition(text, 0)).toEqual({ lineNumber: 1, column: 1 })
    expect(codingGuideOffsetToPosition(text, 2)).toEqual({ lineNumber: 1, column: 3 })
    expect(codingGuideOffsetToPosition(text, 3)).toEqual({ lineNumber: 2, column: 1 })
    expect(codingGuideOffsetToPosition(text, 6)).toEqual({ lineNumber: 3, column: 1 })
  })
})

describe('planCodingGuideLineEdit', () => {
  function lineEdit(content: string | null, edit: Parameters<typeof planCodingGuideEdit>[1]) {
    const planned = planCodingGuideEdit(content, edit)
    if (!planned.ok) {
      throw new Error(planned.reason)
    }
    return planCodingGuideLineEdit(content ?? '', planned.plan)
  }

  it('turns an insertion that starts mid-line into whole inserted lines', () => {
    const content = 'for (x) {\n    total += x\n}\n'
    expect(
      lineEdit(content, {
        kind: 'edit',
        oldText: '    total += x\n',
        newText: '    if (x < 0) {\n      fail()\n    }\n    total += x\n'
      })
    ).toEqual({
      startLine: 1,
      removedLines: [],
      insertedLines: ['    if (x < 0) {', '      fail()', '    }']
    })
  })

  it('reports replaced and deleted lines whole', () => {
    expect(lineEdit('a\n  return 1\n}\n', { kind: 'edit', oldText: '1', newText: '2' })).toEqual({
      startLine: 1,
      removedLines: ['  return 1'],
      insertedLines: ['  return 2']
    })
    expect(lineEdit('a\nb\nc\n', { kind: 'edit', oldText: 'b\n', newText: '' })).toEqual({
      startLine: 1,
      removedLines: ['b'],
      insertedLines: []
    })
  })

  it('treats a new file and an append past the last line as insertions', () => {
    expect(lineEdit(null, { kind: 'create', text: 'a\nb\n' })).toEqual({
      startLine: 0,
      removedLines: [],
      insertedLines: ['a', 'b']
    })
    expect(lineEdit('a', { kind: 'edit', oldText: 'a', newText: 'a\nb' })).toEqual({
      startLine: 1,
      removedLines: [],
      insertedLines: ['b']
    })
  })
})

describe('CodingGuideSchema', () => {
  const step = {
    id: 's1',
    title: 'Create the module',
    explanation: 'Why',
    file: 'src/a.ts',
    edit: { kind: 'create', text: 'export {}\n' }
  }
  const guide = { version: 1, id: 'g', title: 'T', summary: '', steps: [step] }

  it('accepts a minimal guide', () => {
    expect(CodingGuideSchema.safeParse(guide).success).toBe(true)
  })

  it('rejects paths that leave the workspace and duplicate step ids', () => {
    for (const file of [
      '/etc/passwd',
      '../a.ts',
      'src/../../a.ts',
      'C:/a.ts',
      'src\\a.ts',
      'a//b'
    ]) {
      expect(CodingGuideSchema.safeParse({ ...guide, steps: [{ ...step, file }] }).success).toBe(
        false
      )
    }
    expect(CodingGuideSchema.safeParse({ ...guide, steps: [step, step] }).success).toBe(false)
  })
})
