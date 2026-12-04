import type { editor } from 'monaco-editor'

const STEP_HIGHLIGHT_CLASS = 'coding-guide-step-line'

let stepHighlight: editor.IEditorDecorationsCollection | null = null

/** Mark the lines the last step wrote, so the eye finds them once the cursor stops. */
export function showCodingGuideStepHighlight(
  instance: editor.IStandaloneCodeEditor,
  lines: { startLineNumber: number; endLineNumber: number }
): void {
  stepHighlight?.clear()
  stepHighlight = instance.createDecorationsCollection([
    {
      range: {
        startLineNumber: lines.startLineNumber,
        startColumn: 1,
        endLineNumber: lines.endLineNumber,
        endColumn: 1
      },
      options: { isWholeLine: true, className: STEP_HIGHLIGHT_CLASS }
    }
  ])
}

export function clearCodingGuideStepHighlight(): void {
  stepHighlight?.clear()
  stepHighlight = null
}
