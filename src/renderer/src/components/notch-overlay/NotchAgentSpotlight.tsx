import React from 'react'
import {
  ArrowUpRight,
  Check,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft,
  Moon
} from 'lucide-react'
import { AgentStateDot } from '@/components/AgentStateDot'
import { AgentIcon } from '@/lib/agent-catalog'
import { agentTypeToIconAgent, formatAgentTypeLabel } from '@/lib/agent-status'
import { cn } from '@/lib/utils'
import { translate } from '@/i18n/i18n'
import type { DashboardCard } from '../../../../shared/dashboard-snapshot'
import { displayTimestamp, formatStartedAgo } from '../dashboard-popout/dashboard-card-elapsed-time'
import { notchRowDetail } from './notch-overlay-agents'
import { notchDetailTone, notchStateLabel } from './notch-agent-state-label'

const IDENTITY_HEIGHT_PX = 60
const DETAIL_HEIGHT_PX = 34
const CONTROLS_HEIGHT_PX = 34
const SPOTLIGHT_GAP_PX = 10
export const NOTCH_SPOTLIGHT_HEIGHT_PX =
  IDENTITY_HEIGHT_PX + DETAIL_HEIGHT_PX + CONTROLS_HEIGHT_PX + 2 * SPOTLIGHT_GAP_PX

const REVIEW_PRESENTATION = {
  open: { icon: GitPullRequest, tone: 'text-emerald-300' },
  draft: { icon: GitPullRequestDraft, tone: 'text-[color:var(--notch-text-secondary)]' },
  merged: { icon: GitMerge, tone: 'text-violet-300' },
  closed: { icon: GitPullRequestClosed, tone: 'text-[color:var(--notch-danger)]' }
} as const

function reviewLabel(state: keyof typeof REVIEW_PRESENTATION): string {
  switch (state) {
    case 'open':
      return translate('dashboardPopout.card.review.open', 'Open review')
    case 'draft':
      return translate('dashboardPopout.card.review.draft', 'Draft review')
    case 'merged':
      return translate('dashboardPopout.card.review.merged', 'Merged review')
    case 'closed':
      return translate('dashboardPopout.card.review.closed', 'Closed review')
  }
}

function ReviewBadge({ card }: { card: DashboardCard }): React.JSX.Element | null {
  if (!card.review) {
    return null
  }
  const { icon: Icon, tone } = REVIEW_PRESENTATION[card.review.state]
  return (
    <span
      role="img"
      aria-label={`${reviewLabel(card.review.state)} #${card.review.number}`}
      className={cn('flex items-center gap-1 text-[12px] tabular-nums', tone)}
    >
      <Icon className="size-3.5" aria-hidden />#{card.review.number}
    </span>
  )
}

function SpotlightAction({
  label,
  onClick,
  children,
  variant = 'ghost'
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
  variant?: 'ghost' | 'accent'
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full text-white focus-visible:outline-none',
        variant === 'accent'
          ? 'bg-[color:var(--notch-accent)] hover:brightness-110'
          : 'bg-white/10 hover:bg-white/20'
      )}
      style={{ width: CONTROLS_HEIGHT_PX, height: CONTROLS_HEIGHT_PX }}
    >
      {children}
    </button>
  )
}

function revealCard(card: DashboardCard): void {
  void window.api.notchOverlay.revealAgent({
    repoId: card.repoId,
    worktreeId: card.worktreeId,
    executionHostId: card.executionHostId,
    tabId: card.tabId,
    leafId: card.leafId
  })
}

/** The one agent in focus: who it is, what it last said or asked, and the actions on it. */
export function NotchAgentSpotlight({
  card,
  now
}: {
  card: DashboardCard
  now: number
}): React.JSX.Element {
  const detail = notchRowDetail(card)
  const state = notchStateLabel(card.bucket)
  const since = displayTimestamp(card)
  return (
    <div
      className="flex flex-col"
      style={{ height: NOTCH_SPOTLIGHT_HEIGHT_PX, gap: SPOTLIGHT_GAP_PX }}
      data-notch-spotlight={card.paneKey}
    >
      <div className="flex items-center gap-3.5" style={{ height: IDENTITY_HEIGHT_PX }}>
        <button
          type="button"
          onClick={() => revealCard(card)}
          aria-label={translate('auto.components.notchOverlay.NotchOverlayRoot.open', 'Open in Argus')}
          className="notch-panel-row flex shrink-0 items-center justify-center focus-visible:outline-none"
          style={{ width: IDENTITY_HEIGHT_PX, height: IDENTITY_HEIGHT_PX }}
        >
          <AgentIcon agent={agentTypeToIconAgent(card.agentType)} size={30} />
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[17px] font-semibold leading-tight text-white">
              {card.task || card.worktreeName}
            </span>
            <span className="shrink-0 rounded-[5px] bg-white/15 px-1.5 text-[10px] font-semibold leading-[16px] text-white/90">
              {formatAgentTypeLabel(card.agentType)}
            </span>
          </span>
          <span className="truncate text-[13px] leading-tight text-[color:var(--notch-text-secondary)]">
            {card.worktreeName} · {card.repoName}
          </span>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className={cn('flex items-center gap-1.5 text-[12px] font-semibold', state.tone)}>
            <AgentStateDot state={card.dotState} />
            {state.text}
          </span>
          {since > 0 ? (
            <span className="text-[11px] text-[color:var(--notch-text-secondary)] tabular-nums">
              {formatStartedAgo(since, now)}
            </span>
          ) : null}
        </div>
      </div>
      <p
        className={cn(
          'line-clamp-2 text-[12px] leading-[17px]',
          notchDetailTone(detail.kind)
        )}
        style={{ height: DETAIL_HEIGHT_PX }}
      >
        {detail.kind === 'location' ? null : detail.text}
      </p>
      <div
        className="grid grid-cols-[1fr_auto_1fr] items-center"
        style={{ height: CONTROLS_HEIGHT_PX }}
      >
        <ReviewBadge card={card} />
        <div className="col-start-2 flex items-center gap-5">
          {card.unseen ? (
            <SpotlightAction
              label={translate(
                'auto.components.notchOverlay.NotchOverlayRoot.markSeen',
                'Mark seen'
              )}
              onClick={() => void window.api.dashboard.ackAgent(card.paneKey)}
            >
              <Check className="size-4" strokeWidth={2.5} />
            </SpotlightAction>
          ) : null}
          <SpotlightAction
            label={translate(
              'auto.components.notchOverlay.NotchOverlayRoot.sleep',
              'Sleep workspace'
            )}
            onClick={() => void window.api.dashboard.sleepWorkspace({ worktreeId: card.worktreeId })}
          >
            <Moon className="size-4" strokeWidth={2.5} />
          </SpotlightAction>
          <SpotlightAction
            label={translate('auto.components.notchOverlay.NotchOverlayRoot.open', 'Open in Argus')}
            onClick={() => revealCard(card)}
            variant="accent"
          >
            <ArrowUpRight className="size-4" strokeWidth={2.5} />
          </SpotlightAction>
        </div>
      </div>
    </div>
  )
}
