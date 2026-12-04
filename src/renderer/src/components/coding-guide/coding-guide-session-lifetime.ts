import { useAppStore, type AppState } from '@/store'
import { useCodingGuideSession } from './coding-guide-session-store'

function pruneAgainst(state: Pick<AppState, 'tabsByWorktree'>): void {
  const openTabIds = new Set(
    Object.values(state.tabsByWorktree).flatMap((tabs) => tabs.map((tab) => tab.id))
  )
  useCodingGuideSession.getState().pruneClosedPanes((tabId) => openTabIds.has(tabId))
}

/** Forget kept guides whose agent terminal has been closed. */
export function pruneCodingGuidesOfClosedPanes(): void {
  pruneAgainst(useAppStore.getState())
}

/** Keep the guide library in step with the terminals that exist; returns the unsubscribe. */
export function watchCodingGuideSessionLifetime(): () => void {
  return useAppStore.subscribe((state, previous) => {
    if (state.tabsByWorktree !== previous.tabsByWorktree) {
      pruneAgainst(state)
    }
  })
}
