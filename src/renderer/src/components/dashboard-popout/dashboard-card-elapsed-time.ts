import { translate } from '@/i18n/i18n'
import type { DashboardCard } from '../../../../shared/dashboard-snapshot'

/** Compact "started N ago" (the card is glanceable — coarse units are fine). */
export function formatStartedAgo(startedAt: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000))
  if (seconds < 60) {
    return translate('dashboardPopout.card.time.justNow', 'just now')
  }
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) {
    return translate('dashboardPopout.card.time.minutes', '{{count}}m', { count: minutes })
  }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return translate('dashboardPopout.card.time.hours', '{{count}}h', { count: hours })
  }
  return translate('dashboardPopout.card.time.days', '{{count}}d', {
    count: Math.floor(hours / 24)
  })
}

/** The timestamp the card's time column counts from: since it finished when the
 *  agent has completed, else since it started — parity with the worktree sidebar. */
export function displayTimestamp(card: Pick<DashboardCard, 'finishedAt' | 'startedAt'>): number {
  return card.finishedAt ?? card.startedAt
}
