import { translate } from '@/i18n/i18n'
import { waitForMountedMonacoEditor } from '@/components/editor/mounted-monaco-editors'
import { planCodingGuideEdit } from '../../../../shared/coding-guide-edit-plan'
import type { CodingGuideMode, CodingGuideStep } from '../../../../shared/coding-guide'
import { pruneCodingGuidesOfClosedPanes } from './coding-guide-session-lifetime'
import { useCodingGuideSession, type CodingGuideSession } from './coding-guide-session-store'
import {
  clearCodingGuideStepHighlight,
  showCodingGuideStepHighlight
} from './coding-guide-step-highlight'
import {
  clearCodingGuideStepUndo,
  forgetCodingGuideStepUndo,
  rememberCodingGuideStepUndo
} from './coding-guide-step-undo'
import { readCodingGuideEditorText, typeCodingGuideEdit } from './coding-guide-typing'
import {
  runCodingGuideGhostTyping,
  type CodingGuideGhostCommand
} from './coding-guide-ghost-typing'
import {
  codingGuideFileExists,
  createCodingGuideFile,
  resolveCodingGuideWorkspace,
  saveCodingGuideFile,
  showCodingGuideFile
} from './coding-guide-workspace-files'

const EDITOR_MOUNT_TIMEOUT_MS = 10_000
const PAUSE_POLL_MS = 100
// A beat to read the result before the next file opens.
const AUTO_ADVANCE_DELAY_MS = 1_500

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function liveSession(guideId: string): CodingGuideSession | null {
  const session = useCodingGuideSession.getState().session
  return session?.guide.id === guideId ? session : null
}

/** Type mode, when the step's place is gone: the user makes the change by hand and says when. */
async function waitForManualStep(guideId: string): Promise<boolean> {
  for (;;) {
    const session = liveSession(guideId)
    if (!session) {
      return false
    }
    if (session.typingCommand !== null) {
      return true
    }
    await sleep(PAUSE_POLL_MS)
  }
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

async function typeStep(
  guideId: string,
  worktreeId: string,
  mode: CodingGuideMode,
  step: CodingGuideStep
): Promise<void> {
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
  clearCodingGuideStepHighlight()
  if (!planned.ok) {
    // Why: free typing lets earlier steps drift from the script, so a lost anchor is expected here, not an error.
    const drifted = planned.reason === 'not-found' || planned.reason === 'ambiguous'
    if (mode !== 'type' || !drifted || step.edit.kind !== 'edit') {
      throw new Error(planFailureMessage(planned.reason, step.file))
    }
    rememberCodingGuideStepUndo(guideId, step.id, current)
    useCodingGuideSession.getState().patch({
      typing: {
        stage: 'manual',
        complete: false,
        manual: { oldText: step.edit.oldText, newText: step.edit.newText }
      }
    })
    instance.focus()
    if (await waitForManualStep(guideId)) {
      useCodingGuideSession.getState().patch({ typing: null, typingCommand: null })
      await saveCodingGuideFile(filePath, instance.getModel()?.getValue() ?? '')
    }
    return
  }
  rememberCodingGuideStepUndo(guideId, step.id, step.edit.kind === 'create' ? null : current)
  const typed =
    mode === 'type'
      ? await runCodingGuideGhostTyping(instance, planned.plan, {
          command: () => liveSession(guideId)?.typingCommand ?? null,
          isAborted: () => liveSession(guideId) === null,
          finishWhenComplete: () => useCodingGuideSession.getState().autoAdvance,
          onState: (state) => {
            if (liveSession(guideId)) {
              useCodingGuideSession.getState().patch({ typing: state })
            }
          }
        })
      : await typeCodingGuideEdit(instance, planned.plan, {
          // Why: a closed guide still finishes its step, so no file is left half-written.
          isInstant: () => liveSession(guideId)?.skipTyping !== false,
          charsPerSecond: () => useCodingGuideSession.getState().charsPerSecond,
          waitWhilePaused: async () => {
            while (liveSession(guideId)?.phase === 'paused') {
              await sleep(PAUSE_POLL_MS)
            }
          }
        })
  if (liveSession(guideId)) {
    useCodingGuideSession.getState().patch({ typing: null, typingCommand: null })
  }
  if (!typed) {
    // Why: the guide was closed mid-step; what the user typed is theirs, so nothing is undone or saved for them.
    forgetCodingGuideStepUndo(guideId, step.id)
    return
  }
  showCodingGuideStepHighlight(instance, typed)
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
    await typeStep(guideId, session.worktreeId, session.mode, step)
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

/** Leave the start screen in the mode the user picked and begin the first step. */
export async function startCodingGuide(mode: CodingGuideMode): Promise<void> {
  const store = useCodingGuideSession.getState()
  if (store.session?.phase !== 'intro') {
    return
  }
  store.patch({ mode, phase: 'ready' })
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

export function commandCodingGuideTyping(command: CodingGuideGhostCommand): void {
  const store = useCodingGuideSession.getState()
  if (store.session?.mode === 'type' && store.session.phase === 'playing') {
    store.patch({ typingCommand: command })
  }
}

export function finishCodingGuideStepNow(): void {
  const store = useCodingGuideSession.getState()
  if (store.session?.phase === 'playing' || store.session?.phase === 'paused') {
    store.patch({ skipTyping: true, phase: 'playing' })
  }
}

/** Put the open guide away. It stays in the library with its progress, so this is never a loss. */
export function closeCodingGuide(): void {
  clearCodingGuideStepHighlight()
  useCodingGuideSession.getState().shelve()
  // Why: an open guide outlives its closed terminal only until it is put away.
  pruneCodingGuidesOfClosedPanes()
}

/** The guide is over (finished, or the user no longer wants it): forget it. */
export function discardCodingGuide(guideId: string): void {
  if (useCodingGuideSession.getState().session?.guide.id === guideId) {
    clearCodingGuideStepHighlight()
  }
  clearCodingGuideStepUndo(guideId)
  useCodingGuideSession.getState().discard(guideId)
}
