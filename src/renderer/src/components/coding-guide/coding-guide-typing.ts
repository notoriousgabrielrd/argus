import type { editor } from 'monaco-editor'
import {
  codingGuideOffsetToPosition,
  type CodingGuideEditPlan
} from '../../../../shared/coding-guide-edit-plan'

const EDIT_SOURCE = 'coding-guide'
const TICK_MS = 30
// Long enough to see what is about to be replaced before it disappears.
const DELETE_PREVIEW_MS = 600

export type CodingGuideTypingControl = {
  /** Finish the step in one edit: the user skipped ahead or closed the guide mid-step. */
  isInstant: () => boolean
  waitWhilePaused: () => Promise<void>
  charsPerSecond: () => number
}

type Position = { lineNumber: number; column: number }

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function advance(position: Position, typed: string): Position {
  const lastBreak = typed.lastIndexOf('\n')
  if (lastBreak === -1) {
    return { lineNumber: position.lineNumber, column: position.column + typed.length }
  }
  return {
    lineNumber: position.lineNumber + typed.split('\n').length - 1,
    column: typed.length - lastBreak
  }
}

/** Why: a person types indentation as one keystroke, and char-by-char spaces only slow the watcher down. */
function nextChunk(remaining: string, size: number): string {
  const lineBreak = /^\n[ \t]*/.exec(remaining)
  if (lineBreak) {
    return lineBreak[0]
  }
  const untilBreak = remaining.indexOf('\n')
  return remaining.slice(0, untilBreak === -1 ? size : Math.min(size, untilBreak))
}

function editorText(model: editor.ITextModel): string {
  // Why: plans are computed on LF text, and a CRLF model would shift every offset.
  return model.getLinesContent().join('\n')
}

export function readCodingGuideEditorText(instance: editor.IStandaloneCodeEditor): string | null {
  const model = instance.getModel()
  return model ? editorText(model) : null
}

/** Type one planned edit into the editor; resolves with the range of lines it wrote. */
export async function typeCodingGuideEdit(
  instance: editor.IStandaloneCodeEditor,
  plan: CodingGuideEditPlan,
  control: CodingGuideTypingControl
): Promise<{ startLineNumber: number; endLineNumber: number }> {
  const model = instance.getModel()
  if (!model) {
    throw new Error('The editor has no file loaded.')
  }
  const text = editorText(model)
  const start = codingGuideOffsetToPosition(text, plan.offset)
  instance.pushUndoStop()

  if (plan.deleteLength > 0) {
    const end = codingGuideOffsetToPosition(text, plan.offset + plan.deleteLength)
    const range = {
      startLineNumber: start.lineNumber,
      startColumn: start.column,
      endLineNumber: end.lineNumber,
      endColumn: end.column
    }
    instance.setSelection(range)
    instance.revealRangeInCenterIfOutsideViewport(range)
    if (!control.isInstant()) {
      await sleep(DELETE_PREVIEW_MS)
      await control.waitWhilePaused()
    }
    instance.executeEdits(EDIT_SOURCE, [{ range, text: '' }])
  }

  let cursor = start
  let remaining = plan.insertText
  instance.setPosition(cursor)
  instance.revealPositionInCenterIfOutsideViewport(cursor)
  while (remaining.length > 0) {
    const instant = control.isInstant()
    const chunk = instant
      ? remaining
      : nextChunk(remaining, Math.max(1, Math.round((control.charsPerSecond() * TICK_MS) / 1000)))
    instance.executeEdits(EDIT_SOURCE, [
      {
        range: {
          startLineNumber: cursor.lineNumber,
          startColumn: cursor.column,
          endLineNumber: cursor.lineNumber,
          endColumn: cursor.column
        },
        text: chunk,
        forceMoveMarkers: true
      }
    ])
    cursor = advance(cursor, chunk)
    remaining = remaining.slice(chunk.length)
    instance.setPosition(cursor)
    instance.revealPositionInCenterIfOutsideViewport(cursor)
    if (!instant && remaining.length > 0) {
      await sleep(TICK_MS)
      await control.waitWhilePaused()
    }
  }
  instance.pushUndoStop()
  return { startLineNumber: start.lineNumber, endLineNumber: cursor.lineNumber }
}
