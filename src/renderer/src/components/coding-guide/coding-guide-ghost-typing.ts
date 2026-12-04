import type { editor } from 'monaco-editor'
import {
  planCodingGuideLineEdit,
  type CodingGuideEditPlan
} from '../../../../shared/coding-guide-edit-plan'
import {
  alignCodingGuideGhost,
  type CodingGuideGhostAlignment
} from '../../../../shared/coding-guide-ghost-alignment'

const EDIT_SOURCE = 'coding-guide'
const POLL_MS = 100
// monaco.editor.EndOfLinePreference.LF — the suggestion is LF text, so compare in LF.
const LF = 1
// monaco.editor.TrackedRangeStickiness.AlwaysGrowsWhenTypingAtEdges
const GROWS_AT_EDGES = 0
// monaco.editor.MouseTargetType.CONTENT_VIEW_ZONE
const CONTENT_VIEW_ZONE = 8

/** `replace`: the code this step swaps out is still untouched; `typing`: the user is writing. */
export type CodingGuideGhostStage = 'replace' | 'typing'
export type CodingGuideGhostCommand = 'done' | 'use-suggestion'

export type CodingGuideGhostControl = {
  /** What the user asked for from the panel, if anything. */
  command: () => CodingGuideGhostCommand | null
  isAborted: () => boolean
  /** Finish on its own once the whole suggestion is typed. */
  finishWhenComplete: () => boolean
  onState: (state: { stage: CodingGuideGhostStage; complete: boolean }) => void
}

function ghostZoneNode(instance: editor.IStandaloneCodeEditor, lines: string[]): HTMLElement {
  const node = document.createElement('div')
  node.className = 'coding-guide-ghost-zone'
  instance.applyFontInfo(node)
  for (const line of lines) {
    const row = document.createElement('div')
    row.textContent = line === '' ? ' ' : line
    node.appendChild(row)
  }
  return node
}

/**
 * Run one step in type mode. The user types freely in the real editor; the step's suggested
 * code shows as ghost text around what they write. Resolves with the lines the step covers,
 * or `null` when the guide was closed (what the user typed stays theirs).
 */
export async function runCodingGuideGhostTyping(
  instance: editor.IStandaloneCodeEditor,
  plan: CodingGuideEditPlan,
  control: CodingGuideGhostControl
): Promise<{ startLineNumber: number; endLineNumber: number } | null> {
  const model = instance.getModel()
  if (!model) {
    throw new Error('The editor has no file loaded.')
  }
  const lineEdit = planCodingGuideLineEdit(model.getLinesContent().join('\n'), plan)
  const targetLines = lineEdit.insertedLines
  const suggestion = targetLines.join('\n')
  const replaced = lineEdit.removedLines.join('\n')
  const replaces = lineEdit.removedLines.length > 0
  const firstLine = lineEdit.startLine + 1
  instance.pushUndoStop()
  let initialRange: {
    startLineNumber: number
    startColumn: number
    endLineNumber: number
    endColumn: number
  }
  if (replaces) {
    const lastLine = firstLine + lineEdit.removedLines.length - 1
    initialRange = {
      startLineNumber: firstLine,
      startColumn: 1,
      endLineNumber: lastLine,
      endColumn: model.getLineMaxColumn(lastLine)
    }
  } else {
    // Why: new lines need a line to be typed on, so open one — already indented — where they go.
    const indent = /^[ \t]*/.exec(targetLines[0] ?? '')?.[0] ?? ''
    const pastEnd = firstLine > model.getLineCount()
    const at = pastEnd
      ? { lineNumber: firstLine - 1, column: model.getLineMaxColumn(firstLine - 1) }
      : { lineNumber: firstLine, column: 1 }
    instance.executeEdits(EDIT_SOURCE, [
      {
        range: {
          startLineNumber: at.lineNumber,
          startColumn: at.column,
          endLineNumber: at.lineNumber,
          endColumn: at.column
        },
        text: pastEnd ? `\n${indent}` : `${indent}\n`
      }
    ])
    initialRange = {
      startLineNumber: firstLine,
      startColumn: 1,
      endLineNumber: firstLine,
      endColumn: 1 + indent.length
    }
  }
  // Why: the step's place must follow the user's edits, so a sticky decoration tracks it instead of offsets.
  const region = instance.createDecorationsCollection([
    { range: initialRange, options: { stickiness: GROWS_AT_EDGES } }
  ])
  const hints = instance.createDecorationsCollection()
  let zoneIds: string[] = []
  let alignment: CodingGuideGhostAlignment = {
    inline: '',
    trailing: '',
    zones: [],
    complete: false
  }
  let command: CodingGuideGhostCommand | null = null
  let frame: number | null = null

  const regionRange = (): NonNullable<ReturnType<typeof region.getRange>> =>
    region.getRange(0) ?? model.getFullModelRange()

  const render = (): void => {
    frame = null
    const range = regionRange()
    const text = model.getValueInRange(range, LF)
    const userLines = text.split('\n')
    const untouched = replaces && text === replaced
    const position = instance.getPosition()
    const inside = position !== null && range.containsPosition(position)
    const cursorLine = inside ? position.lineNumber - range.startLineNumber : -1
    alignment = untouched
      ? {
          inline: '',
          trailing: '',
          zones: [{ afterLine: userLines.length - 1, lines: targetLines }],
          complete: false
        }
      : alignCodingGuideGhost({
          userLines,
          targetLines,
          cursorLine,
          cursorColumn: inside ? position.column - (cursorLine === 0 ? range.startColumn : 1) : 0
        })

    const decorations: editor.IModelDeltaDecoration[] = []
    if (untouched) {
      decorations.push({ range, options: { inlineClassName: 'coding-guide-removal' } })
    }
    if (inside && alignment.inline !== '') {
      decorations.push({
        range: {
          startLineNumber: position.lineNumber,
          startColumn: position.column,
          endLineNumber: position.lineNumber,
          endColumn: position.column
        },
        options: {
          showIfCollapsed: true,
          after: { content: alignment.inline, inlineClassName: 'coding-guide-ghost-text' }
        }
      })
    }
    if (inside && alignment.trailing !== '') {
      const column = model.getLineMaxColumn(position.lineNumber)
      decorations.push({
        range: {
          startLineNumber: position.lineNumber,
          startColumn: column,
          endLineNumber: position.lineNumber,
          endColumn: column
        },
        options: {
          showIfCollapsed: true,
          after: { content: alignment.trailing, inlineClassName: 'coding-guide-ghost-text' }
        }
      })
    }
    hints.set(decorations)
    instance.changeViewZones((accessor) => {
      for (const id of zoneIds) {
        accessor.removeZone(id)
      }
      zoneIds = alignment.zones.map((zone) =>
        accessor.addZone({
          afterLineNumber: range.startLineNumber + zone.afterLine,
          heightInLines: zone.lines.length,
          domNode: ghostZoneNode(instance, zone.lines)
        })
      )
    })
    control.onState({ stage: untouched ? 'replace' : 'typing', complete: alignment.complete })
  }

  const scheduleRender = (): void => {
    if (frame === null) {
      frame = window.requestAnimationFrame(render)
    }
  }

  /** Tab writes the suggested rest of the line; with nothing suggested it stays a normal Tab. */
  const acceptLine = (): boolean => {
    const position = instance.getPosition()
    if (!position || (alignment.inline === '' && alignment.trailing === '')) {
      return false
    }
    const column =
      alignment.inline === '' ? model.getLineMaxColumn(position.lineNumber) : position.column
    const text = alignment.inline === '' ? alignment.trailing : alignment.inline
    instance.executeEdits(EDIT_SOURCE, [
      {
        range: {
          startLineNumber: position.lineNumber,
          startColumn: column,
          endLineNumber: position.lineNumber,
          endColumn: column
        },
        text,
        forceMoveMarkers: true
      }
    ])
    instance.setPosition({ lineNumber: position.lineNumber, column: column + text.length })
    return true
  }

  const keys = instance.onKeyDown((event) => {
    const key = event.browserEvent.key
    if (key === 'Tab' && !event.shiftKey && acceptLine()) {
      event.preventDefault()
      event.stopPropagation()
    } else if (key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      // Why: Cmd on macOS and Ctrl elsewhere — "I'm done with this step", keeping what was typed.
      event.preventDefault()
      event.stopPropagation()
      command = 'done'
    }
  })
  // Why: ghost lines are not real lines, so a click on one opens a real line there to type on.
  const zoneClicks = instance.onMouseDown((event) => {
    if (event.target.type !== CONTENT_VIEW_ZONE) {
      return
    }
    const lineNumber = event.target.detail.afterLineNumber
    const range = regionRange()
    if (lineNumber < range.startLineNumber || lineNumber > range.endLineNumber) {
      return
    }
    event.event.preventDefault()
    instance.setPosition({ lineNumber, column: model.getLineMaxColumn(lineNumber) })
    instance.focus()
    if (model.getLineContent(lineNumber).trim() !== '') {
      instance.trigger(EDIT_SOURCE, 'type', { text: '\n' })
    }
  })
  const contentChanges = instance.onDidChangeModelContent(scheduleRender)
  const cursorChanges = instance.onDidChangeCursorPosition(scheduleRender)

  const cleanup = (): void => {
    if (frame !== null) {
      window.cancelAnimationFrame(frame)
    }
    keys.dispose()
    zoneClicks.dispose()
    contentChanges.dispose()
    cursorChanges.dispose()
    hints.clear()
    region.clear()
    instance.changeViewZones((accessor) => {
      for (const id of zoneIds) {
        accessor.removeZone(id)
      }
    })
  }

  if (replaces) {
    // Why: with the old code selected, the first key replaces it — the editor's own behavior, no special mode.
    // Starting after the indentation keeps it, so the replacement lands at the same depth.
    const indent = /^[ \t]*/.exec(lineEdit.removedLines[0])?.[0].length ?? 0
    instance.setSelection({ ...initialRange, startColumn: 1 + indent })
  } else {
    instance.setPosition({ lineNumber: firstLine, column: initialRange.endColumn })
  }
  instance.revealRangeInCenterIfOutsideViewport(initialRange)
  instance.focus()
  render()

  for (;;) {
    if (control.isAborted()) {
      cleanup()
      return null
    }
    const asked = command ?? control.command()
    if (asked === 'use-suggestion') {
      const range = regionRange()
      instance.executeEdits(EDIT_SOURCE, [
        targetLines.length > 0
          ? { range, text: suggestion }
          : {
              // A step that only deletes takes the lines with it, not just their text.
              range: {
                startLineNumber: range.startLineNumber,
                startColumn: 1,
                endLineNumber: Math.min(range.endLineNumber + 1, model.getLineCount()),
                endColumn: range.endLineNumber < model.getLineCount() ? 1 : range.endColumn
              },
              text: ''
            }
      ])
      break
    }
    if (asked === 'done' || (alignment.complete && control.finishWhenComplete())) {
      break
    }
    await new Promise((resolve) => window.setTimeout(resolve, POLL_MS))
  }

  const written = regionRange()
  cleanup()
  instance.pushUndoStop()
  return { startLineNumber: written.startLineNumber, endLineNumber: written.endLineNumber }
}
