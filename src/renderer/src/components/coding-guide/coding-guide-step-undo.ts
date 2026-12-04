import { translate } from '@/i18n/i18n'
import { waitForMountedMonacoEditor } from '@/components/editor/mounted-monaco-editors'
import type { CodingGuideStep } from '../../../../shared/coding-guide'
import { codingGuideStepBackIndex, useCodingGuideSession } from './coding-guide-session-store'
import { clearCodingGuideStepHighlight } from './coding-guide-step-highlight'
import {
  deleteCodingGuideFile,
  resolveCodingGuideWorkspace,
  saveCodingGuideFile,
  showCodingGuideFile
} from './coding-guide-workspace-files'

const EDITOR_MOUNT_TIMEOUT_MS = 10_000

/** What each played step replaced, so "Back" can put it back; `null` means the step created the file. */
const stepUndo = new Map<string, { before: string | null }>()

function undoKey(guideId: string, stepId: string): string {
  return `${guideId}\u0000${stepId}`
}

export function rememberCodingGuideStepUndo(
  guideId: string,
  stepId: string,
  before: string | null
): void {
  stepUndo.set(undoKey(guideId, stepId), { before })
}

export function forgetCodingGuideStepUndo(guideId: string, stepId: string): void {
  stepUndo.delete(undoKey(guideId, stepId))
}

export function clearCodingGuideStepUndo(guideId: string): void {
  for (const key of stepUndo.keys()) {
    if (key.startsWith(`${guideId}\u0000`)) {
      stepUndo.delete(key)
    }
  }
}

async function revertStep(
  worktreeId: string,
  step: CodingGuideStep,
  before: string | null
): Promise<void> {
  const workspace = resolveCodingGuideWorkspace(worktreeId)
  clearCodingGuideStepHighlight()
  if (before === null) {
    await deleteCodingGuideFile(workspace, step.file)
    return
  }
  const filePath = showCodingGuideFile(workspace, step.file)
  const instance = await waitForMountedMonacoEditor(filePath, EDITOR_MOUNT_TIMEOUT_MS)
  const model = instance?.getModel()
  if (!instance || !model) {
    throw new Error(
      translate('codingGuide.failure.editorTimeout', 'The editor did not open {{file}}.', {
        file: step.file
      })
    )
  }
  instance.pushUndoStop()
  instance.executeEdits('coding-guide', [{ range: model.getFullModelRange(), text: before }])
  instance.pushUndoStop()
  await saveCodingGuideFile(filePath, model.getValue())
}

/** Undo the latest finished step and stop on it, ready to be played again. */
export async function stepBackCodingGuide(): Promise<void> {
  const store = useCodingGuideSession.getState()
  const session = store.session
  const index = session ? codingGuideStepBackIndex(session) : null
  if (!session || index === null) {
    return
  }
  const guideId = session.guide.id
  const step = session.guide.steps[index]
  const undo = stepUndo.get(undoKey(guideId, step.id))
  if (!undo) {
    store.patch({
      phase: 'failed',
      failure: translate(
        'codingGuide.failure.noUndo',
        'This step was written before the app restarted, so it cannot be undone here.'
      )
    })
    return
  }
  store.patch({ phase: 'reverting', failure: null })
  try {
    await revertStep(session.worktreeId, step, undo.before)
  } catch (error) {
    if (useCodingGuideSession.getState().session?.guide.id === guideId) {
      store.patch({
        phase: 'failed',
        failure: error instanceof Error ? error.message : String(error)
      })
    }
    return
  }
  stepUndo.delete(undoKey(guideId, step.id))
  const current = useCodingGuideSession.getState().session
  if (current?.guide.id !== guideId) {
    return
  }
  store.patch({
    stepIndex: index,
    phase: 'ready',
    stepStatuses: current.stepStatuses.map((status, at) => (at >= index ? 'pending' : status))
  })
}
