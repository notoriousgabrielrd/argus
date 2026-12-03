import type { editor } from 'monaco-editor'
import { translate } from '@/i18n/i18n'
import { waitForMountedMonacoEditor } from '@/components/editor/mounted-monaco-editors'
import { planCodingGuideEdit } from '../../../../shared/coding-guide-edit-plan'
import type { CodingGuideStep } from '../../../../shared/coding-guide'
import {
  codingGuideStepBackIndex,
  useCodingGuideSession,
  type CodingGuideSession
} from './coding-guide-session-store'
import { readCodingGuideEditorText, typeCodingGuideEdit } from './coding-guide-typing'
import {
  codingGuideFileExists,
  createCodingGuideFile,
  deleteCodingGuideFile,
  resolveCodingGuideWorkspace,
  saveCodingGuideFile,
  showCodingGuideFile
} from './coding-guide-workspace-files'

const EDITOR_MOUNT_TIMEOUT_MS = 10_000
const PAUSE_POLL_MS = 100
// A beat to read the result before the next file opens.
const AUTO_ADVANCE_DELAY_MS = 1_500
const STEP_HIGHLIGHT_CLASS = 'coding-guide-step-line'

let stepHighlight: editor.IEditorDecorationsCollection | null = null

/** What each played step replaced, so "Back" can put it back; `null` means the step created the file. */
const stepUndo = new Map<string, { before: string | null }>()

function undoKey(guideId: string, stepId: string): string {
  return `${guideId}\u0000${stepId}`
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function liveSession(guideId: string): CodingGuideSession | null {
  const session = useCodingGuideSession.getState().session
  return session?.guide.id === guideId ? session : null
}

function planFailureMessage(
  reason: 'file-exists' | 'file-missing' | 'not-found' | 'ambiguous',
  file: string
): string {
  switch (reason) {
    case 'file-exists':
      return translate(
        'codingGuide.failure.fileExists',
        '{{file}} already exists, so this step cannot create it.',
        { file }
      )
    case 'file-missing':
      return translate(
        'codingGuide.failure.fileMissing',
        '{{file}} does not exist, so this step has nothing to edit.',
        { file }
      )
    case 'not-found':
      return translate(
        'codingGuide.failure.notFound',
        'The code this step changes is not in {{file}}. The file differs from what the guide expects.',
        { file }
      )
    case 'ambiguous':
      return translate(
        'codingGuide.failure.ambiguous',
        'The code this step changes appears more than once in {{file}}, so the place is unclear.',
        { file }
      )
  }
}

async function typeStep(guideId: string, worktreeId: string, step: CodingGuideStep): Promise<void> {
  const workspace = resolveCodingGuideWorkspace(worktreeId)
  const exists = await codingGuideFileExists(workspace, step.file)
  if (step.edit.kind === 'create' && !exists) {
    await createCodingGuideFile(workspace, step.file)
  }
  if (step.edit.kind === 'edit' && !exists) {
    throw new Error(planFailureMessage('file-missing', step.file))
  }
  const filePath = showCodingGuideFile(workspace, step.file)
  const instance = await waitForMountedMonacoEditor(filePath, EDITOR_MOUNT_TIMEOUT_MS)
  if (!instance) {
    throw new Error(
      translate('codingGuide.failure.editorTimeout', 'The editor did not open {{file}}.', {
        file: step.file
      })
    )
  }
  const current = readCodingGuideEditorText(instance) ?? ''
  // Why: a file created just now, or left empty by an interrupted run, still counts as new.
  const planned = planCodingGuideEdit(
    step.edit.kind === 'create' && current === '' ? null : current,
    step.edit
  )
  if (!planned.ok) {
    throw new Error(planFailureMessage(planned.reason, step.file))
  }
  stepHighlight?.clear()
  stepUndo.set(undoKey(guideId, step.id), { before: step.edit.kind === 'create' ? null : current })
  const typed = await typeCodingGuideEdit(instance, planned.plan, {
    // Why: a closed guide still finishes its step, so no file is left half-written.
    isInstant: () => liveSession(guideId)?.skipTyping !== false,
    charsPerSecond: () => useCodingGuideSession.getState().charsPerSecond,
    waitWhilePaused: async () => {
      while (liveSession(guideId)?.phase === 'paused') {
        await sleep(PAUSE_POLL_MS)
      }
    }
  })
  stepHighlight = instance.createDecorationsCollection([
    {
      range: {
        startLineNumber: typed.startLineNumber,
        startColumn: 1,
        endLineNumber: typed.endLineNumber,
        endColumn: 1
      },
      options: { isWholeLine: true, className: STEP_HIGHLIGHT_CLASS }
    }
  ])
  await saveCodingGuideFile(filePath, instance.getModel()?.getValue() ?? '')
}

/** Play the current step; with auto-advance on, keep going until the guide ends, fails or is paused between steps. */
export async function playCodingGuideStep(): Promise<void> {
  const store = useCodingGuideSession.getState()
  const session = store.session
  if (
    !session ||
    session.phase === 'playing' ||
    session.phase === 'paused' ||
    session.phase === 'reverting'
  ) {
    return
  }
  const guideId = session.guide.id
  const index = session.stepIndex
  const step = session.guide.steps[index]
  if (!step || session.stepStatuses[index] === 'done') {
    return
  }
  store.patch({ phase: 'playing', failure: null, skipTyping: false })
  try {
    await typeStep(guideId, session.worktreeId, step)
  } catch (error) {
    if (liveSession(guideId)) {
      store.setStepStatus(index, 'failed')
      store.patch({
        phase: 'failed',
        failure: error instanceof Error ? error.message : String(error)
      })
    }
    return
  }
  if (!liveSession(guideId)) {
    return
  }
  store.setStepStatus(index, 'done')
  if (index === session.guide.steps.length - 1) {
    store.patch({ phase: 'finished' })
    return
  }
  store.patch({ phase: 'between-steps' })
  if (!useCodingGuideSession.getState().autoAdvance) {
    return
  }
  await sleep(AUTO_ADVANCE_DELAY_MS)
  const after = liveSession(guideId)
  if (after?.phase === 'between-steps' && after.stepIndex === index) {
    await advanceCodingGuide()
  }
}

/** Move to the next step and play it. */
export async function advanceCodingGuide(): Promise<void> {
  const store = useCodingGuideSession.getState()
  const session = store.session
  if (!session || session.phase !== 'between-steps') {
    return
  }
  store.patch({ stepIndex: session.stepIndex + 1, phase: 'ready' })
  await playCodingGuideStep()
}

export function toggleCodingGuidePause(): void {
  const store = useCodingGuideSession.getState()
  const phase = store.session?.phase
  if (phase === 'playing') {
    store.patch({ phase: 'paused' })
  } else if (phase === 'paused') {
    store.patch({ phase: 'playing' })
  }
}

export function finishCodingGuideStepNow(): void {
  const store = useCodingGuideSession.getState()
  if (store.session?.phase === 'playing' || store.session?.phase === 'paused') {
    store.patch({ skipTyping: true, phase: 'playing' })
  }
}

async function revertStep(
  worktreeId: string,
  step: CodingGuideStep,
  before: string | null
): Promise<void> {
  const workspace = resolveCodingGuideWorkspace(worktreeId)
  stepHighlight?.clear()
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
    if (liveSession(guideId)) {
      store.patch({
        phase: 'failed',
        failure: error instanceof Error ? error.message : String(error)
      })
    }
    return
  }
  stepUndo.delete(undoKey(guideId, step.id))
  const current = liveSession(guideId)
  if (!current) {
    return
  }
  store.patch({
    stepIndex: index,
    phase: 'ready',
    stepStatuses: current.stepStatuses.map((status, at) => (at >= index ? 'pending' : status))
  })
}

export function closeCodingGuide(): void {
  stepHighlight?.clear()
  stepHighlight = null
  stepUndo.clear()
  useCodingGuideSession.getState().close()
}
