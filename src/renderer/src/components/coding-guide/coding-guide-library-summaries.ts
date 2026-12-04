import type { AppState } from '@/store'
import {
  DASHBOARD_MAX_CODING_GUIDES,
  type DashboardCodingGuide
} from '../../../../shared/dashboard-snapshot'
import { useCodingGuideSession } from './coding-guide-session-store'

/** Every kept guide as the notch and the in-app list show it: newest first, with live progress for the open one. */
export function summarizeCodingGuideLibrary(
  appState: Pick<AppState, 'getKnownWorktreeById'>
): DashboardCodingGuide[] {
  const { library, session } = useCodingGuideSession.getState()
  return library.slice(0, DASHBOARD_MAX_CODING_GUIDES).map((entry) => {
    const { guide, worktreeId, paneKey } = entry.payload
    const active = session?.guide.id === guide.id
    const statuses = active ? session.stepStatuses : (entry.progress?.stepStatuses ?? [])
    const worktree = appState.getKnownWorktreeById(worktreeId)
    return {
      id: guide.id,
      title: guide.title,
      worktreeId,
      worktreeName: worktree?.displayName ?? '',
      ...(paneKey ? { paneKey } : {}),
      stepCount: guide.steps.length,
      doneCount: statuses.filter((status) => status === 'done').length,
      active
    }
  })
}
