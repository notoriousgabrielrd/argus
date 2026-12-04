import type { CodingGuideEdit } from './coding-guide'

/** A step reduced to one splice: remove `deleteLength` chars at `offset`, then type `insertText` there. */
export type CodingGuideEditPlan = {
  offset: number
  deleteLength: number
  insertText: string
}

export type CodingGuideEditPlanResult =
  | { ok: true; plan: CodingGuideEditPlan }
  | { ok: false; reason: 'file-exists' | 'file-missing' | 'not-found' | 'ambiguous' }

function commonPrefixLength(a: string, b: string): number {
  const limit = Math.min(a.length, b.length)
  let index = 0
  while (index < limit && a[index] === b[index]) {
    index += 1
  }
  return index
}

function commonSuffixLength(a: string, b: string, floor: number): number {
  const limit = Math.min(a.length, b.length) - floor
  let length = 0
  while (length < limit && a[a.length - 1 - length] === b[b.length - 1 - length]) {
    length += 1
  }
  return length
}

/**
 * Resolve a step against the file as it is right now (`null` when it does not exist).
 * Why: only the part of an edit that actually changes is typed, so the anchor text an agent
 * repeats in oldText/newText is never deleted and retyped in front of the user.
 */
export function planCodingGuideEdit(
  content: string | null,
  edit: CodingGuideEdit
): CodingGuideEditPlanResult {
  if (edit.kind === 'create') {
    return content === null
      ? { ok: true, plan: { offset: 0, deleteLength: 0, insertText: edit.text } }
      : { ok: false, reason: 'file-exists' }
  }
  if (content === null) {
    return { ok: false, reason: 'file-missing' }
  }
  const start = content.indexOf(edit.oldText)
  if (start === -1) {
    return { ok: false, reason: 'not-found' }
  }
  if (content.includes(edit.oldText, start + 1)) {
    return { ok: false, reason: 'ambiguous' }
  }
  const prefix = commonPrefixLength(edit.oldText, edit.newText)
  const suffix = commonSuffixLength(edit.oldText, edit.newText, prefix)
  return {
    ok: true,
    plan: {
      offset: start + prefix,
      deleteLength: edit.oldText.length - prefix - suffix,
      insertText: edit.newText.slice(prefix, edit.newText.length - suffix)
    }
  }
}

export function applyCodingGuideEditPlan(content: string, plan: CodingGuideEditPlan): string {
  return (
    content.slice(0, plan.offset) + plan.insertText + content.slice(plan.offset + plan.deleteLength)
  )
}

/** 1-based line and column of an offset in LF text — the coordinates an editor selects by. */
export function codingGuideOffsetToPosition(
  text: string,
  offset: number
): { lineNumber: number; column: number } {
  let lineNumber = 1
  let lineStart = 0
  for (let index = text.indexOf('\n'); index !== -1 && index < offset; ) {
    lineNumber += 1
    lineStart = index + 1
    index = text.indexOf('\n', lineStart)
  }
  return { lineNumber, column: offset - lineStart + 1 }
}

/** A step as whole lines: `removedLines` starting at `startLine` (0-based) become `insertedLines`. */
export type CodingGuideLineEdit = {
  startLine: number
  removedLines: string[]
  insertedLines: string[]
}

/**
 * Why: a character-level plan can start mid-line (after shared indentation), which gives the
 * typist no line to stand on. Type mode works on whole lines, like a diff.
 */
export function planCodingGuideLineEdit(
  content: string,
  plan: CodingGuideEditPlan
): CodingGuideLineEdit {
  const before = content.split('\n')
  const after = applyCodingGuideEditPlan(content, plan).split('\n')
  const limit = Math.min(before.length, after.length)
  let prefix = 0
  while (prefix < limit && before[prefix] === after[prefix]) {
    prefix += 1
  }
  let suffix = 0
  while (
    suffix < limit - prefix &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  ) {
    suffix += 1
  }
  return {
    startLine: prefix,
    removedLines: before.slice(prefix, before.length - suffix),
    insertedLines: after.slice(prefix, after.length - suffix)
  }
}
