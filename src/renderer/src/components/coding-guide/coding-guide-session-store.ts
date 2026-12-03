import { create } from 'zustand'
import type {
  CodingGuide,
  CodingGuideMode,
  CodingGuideStartPayload
} from '../../../../shared/coding-guide'

export type CodingGuideStepStatus = 'pending' | 'done' | 'failed'
/** `ready` waits for the first play; `between-steps` waits for the user to ask for the next one. */
export type CodingGuidePhase =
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

type CodingGuideSessionState = {
  session: CodingGuideSession | null
  minimized: boolean
  charsPerSecond: CodingGuideSpeed
  autoAdvance: boolean
  start: (payload: CodingGuideStartPayload) => void
  close: () => void
  patch: (changes: Partial<CodingGuideSession>) => void
  setStepStatus: (index: number, status: CodingGuideStepStatus) => void
  setCharsPerSecond: (speed: CodingGuideSpeed) => void
  setAutoAdvance: (autoAdvance: boolean) => void
  setMinimized: (minimized: boolean) => void
}

export const useCodingGuideSession = create<CodingGuideSessionState>((set) => ({
  session: null,
  minimized: false,
  charsPerSecond: 60,
  // Why: the point of the guide is control — each step waits for the user unless they opt out.
  autoAdvance: false,
  start: ({ worktreeId, mode, guide }) =>
    set({
      // Why: a guide an agent just sent must be seen, even if the last one was left minimized.
      minimized: false,
      session: {
        worktreeId,
        mode,
        guide,
        stepIndex: 0,
        stepStatuses: guide.steps.map(() => 'pending'),
        phase: 'ready',
        failure: null,
        skipTyping: false
      }
    }),
  close: () => set({ session: null }),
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
  setMinimized: (minimized) => set({ minimized })
}))
