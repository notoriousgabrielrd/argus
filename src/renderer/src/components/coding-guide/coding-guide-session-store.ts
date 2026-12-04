import { create } from 'zustand'
import type { CodingGuideGhostCommand, CodingGuideGhostStage } from './coding-guide-ghost-typing'
import type {
  CodingGuide,
  CodingGuideMode,
  CodingGuideStartPayload
} from '../../../../shared/coding-guide'

export type CodingGuideStepStatus = 'pending' | 'done' | 'failed'
/**
 * `intro` is the start screen, before the user agreed to anything; `ready` waits for a step to
 * be played; `between-steps` waits for the user to ask for the next one.
 */
export type CodingGuidePhase =
  | 'intro'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'between-steps'
  | 'reverting'
  | 'failed'
  | 'finished'

export const CODING_GUIDE_SPEEDS = [20, 60, 180] as const
export type CodingGuideSpeed = (typeof CODING_GUIDE_SPEEDS)[number]

export type CodingGuideSession = {
  worktreeId: string
  mode: CodingGuideMode
  guide: CodingGuide
  stepIndex: number
  stepStatuses: CodingGuideStepStatus[]
  phase: CodingGuidePhase
  failure: string | null
  /** Set when the user asks to finish the current step at once. */
  skipTyping: boolean
  /** Type mode only, while a step is being typed. `manual`: the step could not be placed in the file. */
  typing: {
    stage: CodingGuideGhostStage | 'manual'
    complete: boolean
    manual?: { oldText: string; newText: string }
  } | null
  /** Type mode only: what the user asked the step to do from the panel. */
  typingCommand: CodingGuideGhostCommand | null
}

/** The step "Back" would undo: the latest finished one at or before the current step. */
export function codingGuideStepBackIndex(session: CodingGuideSession): number | null {
  if (session.phase === 'playing' || session.phase === 'paused' || session.phase === 'reverting') {
    return null
  }
  for (let index = session.stepIndex; index >= 0; index -= 1) {
    if (session.stepStatuses[index] === 'done') {
      return index
    }
  }
  return null
}

/** A guide the user has received and not finished or discarded; dismissing one only puts it away. */
export type CodingGuideLibraryEntry = {
  payload: CodingGuideStartPayload
  receivedAt: number
  /** Where the user left it; null until they press Start. */
  progress: Pick<CodingGuideSession, 'mode' | 'stepIndex' | 'stepStatuses'> | null
}

export function isCodingGuideSessionBusy(session: CodingGuideSession | null): boolean {
  return (
    session?.phase === 'playing' || session?.phase === 'paused' || session?.phase === 'reverting'
  )
}

function shelved(
  library: CodingGuideLibraryEntry[],
  session: CodingGuideSession | null
): CodingGuideLibraryEntry[] {
  if (!session || session.phase === 'intro') {
    return library
  }
  const progress = {
    mode: session.mode,
    stepIndex: session.stepIndex,
    stepStatuses: session.stepStatuses
  }
  return library.map((entry) =>
    entry.payload.guide.id === session.guide.id ? { ...entry, progress } : entry
  )
}

function sessionFrom(entry: CodingGuideLibraryEntry): CodingGuideSession {
  const { worktreeId, mode, guide } = entry.payload
  const stepStatuses: CodingGuideStepStatus[] = entry.progress
    ? entry.progress.stepStatuses.map((status) => (status === 'done' ? 'done' : 'pending'))
    : guide.steps.map(() => 'pending')
  const firstOpen = stepStatuses.indexOf('pending')
  return {
    worktreeId,
    mode: entry.progress?.mode ?? mode,
    guide,
    stepIndex: firstOpen === -1 ? guide.steps.length - 1 : firstOpen,
    stepStatuses,
    phase: !entry.progress ? 'intro' : firstOpen === -1 ? 'finished' : 'ready',
    failure: null,
    skipTyping: false,
    typing: null,
    typingCommand: null
  }
}

type CodingGuideSessionState = {
  session: CodingGuideSession | null
  library: CodingGuideLibraryEntry[]
  /** The list of put-away guides is showing (only meaningful with no session open). */
  chooserOpen: boolean
  minimized: boolean
  charsPerSecond: CodingGuideSpeed
  autoAdvance: boolean
  /** A guide arrived from an agent: keep it quietly until the user asks for it. */
  receive: (payload: CodingGuideStartPayload) => void
  /** Bring a kept guide forward; false when the open one is mid-step and cannot be put away. */
  open: (guideId: string) => boolean
  /** Put the open guide away, keeping it and its progress. */
  shelve: () => void
  /** Forget a guide for good. */
  discard: (guideId: string) => void
  /**
   * Drop guides whose agent pane is gone: a guide only matters while its session is alive.
   * The open guide is spared — it goes the next time this runs after it is put away.
   */
  pruneClosedPanes: (isTabOpen: (tabId: string) => boolean) => void
  setChooserOpen: (chooserOpen: boolean) => void
  patch: (changes: Partial<CodingGuideSession>) => void
  setStepStatus: (index: number, status: CodingGuideStepStatus) => void
  setCharsPerSecond: (speed: CodingGuideSpeed) => void
  setAutoAdvance: (autoAdvance: boolean) => void
  setMinimized: (minimized: boolean) => void
  /** Takes effect on the next step played; a step already being written keeps its mode. */
  setMode: (mode: CodingGuideMode) => void
}

export const useCodingGuideSession = create<CodingGuideSessionState>((set) => ({
  session: null,
  library: [],
  chooserOpen: false,
  minimized: false,
  charsPerSecond: 60,
  // Why: the point of the guide is control — each step waits for the user unless they opt out.
  autoAdvance: false,
  receive: (payload) =>
    set((state) => {
      const entry: CodingGuideLibraryEntry = { payload, receivedAt: Date.now(), progress: null }
      const library = [
        entry,
        ...shelved(state.library, state.session).filter(
          (kept) => kept.payload.guide.id !== payload.guide.id
        )
      ]
      // Why: a guide never takes the screen on its own — the user opens it from the bubble or the notch.
      // The one exception is a corrected script for the guide already on screen.
      const replacesOpen =
        state.session?.guide.id === payload.guide.id && !isCodingGuideSessionBusy(state.session)
      return replacesOpen ? { library, session: sessionFrom(entry), minimized: false } : { library }
    }),
  open: (guideId) => {
    const state = useCodingGuideSession.getState()
    const entry = state.library.find((kept) => kept.payload.guide.id === guideId)
    if (
      !entry ||
      (isCodingGuideSessionBusy(state.session) && state.session?.guide.id !== guideId)
    ) {
      return false
    }
    if (state.session?.guide.id === guideId) {
      set({ minimized: false, chooserOpen: false })
      return true
    }
    const library = shelved(state.library, state.session)
    set({
      library,
      session: sessionFrom(library.find((kept) => kept.payload.guide.id === guideId) ?? entry),
      minimized: false,
      chooserOpen: false
    })
    return true
  },
  shelve: () => set((state) => ({ library: shelved(state.library, state.session), session: null })),
  discard: (guideId) =>
    set((state) => ({
      library: state.library.filter((kept) => kept.payload.guide.id !== guideId),
      session: state.session?.guide.id === guideId ? null : state.session
    })),
  pruneClosedPanes: (isTabOpen) =>
    set((state) => {
      const library = state.library.filter(({ payload }) => {
        // A pane key is `<tabId>:<leafId>`; a guide sent from outside any pane has no session to outlive.
        const tabId = payload.paneKey?.split(':')[0]
        return !tabId || isTabOpen(tabId) || state.session?.guide.id === payload.guide.id
      })
      return library.length === state.library.length ? state : { library }
    }),
  setChooserOpen: (chooserOpen) => set({ chooserOpen }),
  patch: (changes) =>
    set((state) => (state.session ? { session: { ...state.session, ...changes } } : state)),
  setStepStatus: (index, status) =>
    set((state) =>
      state.session
        ? {
            session: {
              ...state.session,
              stepStatuses: state.session.stepStatuses.map((current, at) =>
                at === index ? status : current
              )
            }
          }
        : state
    ),
  setCharsPerSecond: (charsPerSecond) => set({ charsPerSecond }),
  setAutoAdvance: (autoAdvance) => set({ autoAdvance }),
  setMinimized: (minimized) => set({ minimized }),
  setMode: (mode) =>
    set((state) => (state.session ? { session: { ...state.session, mode } } : state))
}))
