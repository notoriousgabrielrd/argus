import { describe, expect, it } from 'vitest'
import { alignCodingGuideGhost } from './coding-guide-ghost-alignment'

const target = [
  'function a() {',
  '  let total = 0',
  '  for (const p of ps) {',
  '    total += p',
  '  }',
  '}'
]

function align(userLines: string[], cursorLine = -1, cursorColumn = 0) {
  return alignCodingGuideGhost({ userLines, targetLines: target, cursorLine, cursorColumn })
}

describe('alignCodingGuideGhost', () => {
  it('suggests the whole step before anything is typed', () => {
    expect(align([''], 0, 0)).toEqual({
      inline: 'function a() {',
      trailing: '',
      zones: [{ afterLine: 0, lines: target.slice(1) }],
      complete: false
    })
  })

  it('shows the rest of the line being typed and the lines still to come', () => {
    expect(align(['function a'], 0, 10)).toEqual({
      inline: '() {',
      trailing: '',
      zones: [{ afterLine: 0, lines: target.slice(1) }],
      complete: false
    })
  })

  it('does not repeat an auto-closed bracket, and pairs a closing brace by its indentation', () => {
    expect(align(['function a()'], 0, 11)).toMatchObject({ inline: '', trailing: ' {' })
    expect(
      alignCodingGuideGhost({
        userLines: ['f()'],
        targetLines: ['f(g(), x)'],
        cursorLine: 0,
        cursorColumn: 2
      })
    ).toMatchObject({ inline: 'g(), x', trailing: '' })
    // After Enter between auto-closed braces: the lone `}` is the outer one, not the loop's.
    expect(align(['function a() {', '  ', '}'], 1, 2)).toEqual({
      inline: 'let total = 0',
      trailing: '',
      zones: [{ afterLine: 1, lines: target.slice(2, 5) }],
      complete: false
    })
  })

  it('keeps suggesting what the user skipped when they write their own line', () => {
    expect(align(['function a() {', '  let sum = 0', '}'], 1, 13)).toEqual({
      inline: '',
      trailing: '',
      zones: [{ afterLine: 1, lines: target.slice(1, 5) }],
      complete: false
    })
  })

  it('follows the user to a later suggested line and leaves the skipped ones above it', () => {
    expect(align(['function a() {', '  for'], 1, 5)).toEqual({
      inline: ' (const p of ps) {',
      trailing: '',
      zones: [
        { afterLine: 0, lines: [target[1]] },
        { afterLine: 1, lines: target.slice(3) }
      ],
      complete: false
    })
  })

  it('is complete once every suggested line is there, even beside extra lines and odd indentation', () => {
    const typed = ['function a() {', '\tlet total = 0', '  // mine', ...target.slice(2)]
    expect(align(typed)).toEqual({ inline: '', trailing: '', zones: [], complete: true })
  })

  it('ignores blank suggested lines when deciding what is left', () => {
    expect(
      alignCodingGuideGhost({
        userLines: ['a'],
        targetLines: ['a', ''],
        cursorLine: 0,
        cursorColumn: 1
      })
    ).toEqual({ inline: '', trailing: '', zones: [], complete: true })
  })
})
