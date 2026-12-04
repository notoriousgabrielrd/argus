import React from 'react'
import {
  Check,
  ChevronRight,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft,
  Moon
} from 'lucide-react'
import { AgentStateDot } from '@/components/AgentStateDot'
import { AgentIcon } from '@/lib/agent-catalog'
import { agentTypeToIconAgent } from '@/lib/agent-status'
import { cn } from '@/lib/utils'
import { translate } from '@/i18n/i18n'
import type { DashboardCard } from '../../../../shared/dashboard-snapshot'
import { displayTimestamp, formatStartedAgo } from '../dashboard-popout/dashboard-card-elapsed-time'
import { notchRowDetail } from './notch-overlay-agents'
import { notchDetailTone, notchStateLabel } from './notch-agent-state-label'

export const NOTCH_AGENT_ROW_HEIGHT_PX = 44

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
      className={cn('flex shrink-0 items-center gap-0.5 text-[11px] tabular-nums', tone)}
    >
      <Icon className="size-3" aria-hidden />#{card.review.number}
    </span>
  )
}

function RowAction({
  label,
  onClick,
  children
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-6 shrink-0 items-center gap-1 rounded-md bg-white/10 px-2 text-[11px] font-medium text-white hover:bg-white/20 focus-visible:outline-none"
    >
      {children}
      {label}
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

/**
 * One agent, readable without clicking: who it is, its state, and what it last said or asked.
 * The row itself opens the agent in Argus; the lesser actions are named buttons, not bare icons.
 */
export function NotchAgentRow({
  card,
  now
}: {
  card: DashboardCard
  now: number
}): React.JSX.Element {
  const detail = notchRowDetail(card)
  const state = notchStateLabel(card.bucket)
  const since = displayTimestamp(card)
  const name = card.conversationName || card.task || card.worktreeName
  return (
    <li
      className={cn(
        'notch-panel-row group relative flex shrink-0 items-center gap-2.5 pr-2 pl-2.5',
        card.bucket === 'attention' && 'notch-row-attention'
      )}
      style={{ height: NOTCH_AGENT_ROW_HEIGHT_PX }}
      data-notch-agent-row={card.paneKey}
    >
      <span className="relative flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.06]">
        <AgentIcon agent={agentTypeToIconAgent(card.agentType)} size={15} />
        <span className="absolute -right-0.5 -bottom-0.5 flex">
          <AgentStateDot state={card.dotState} />
        </span>
      </span>
      <button
        type="button"
        onClick={() => revealCard(card)}
        aria-label={translate(
          'auto.components.notchOverlay.NotchOverlayRoot.openAgent',
          'Open {{name}} in Argus',
          { name }
        )}
        className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left focus-visible:outline-none"
      >
        <span className="flex w-full min-w-0 items-baseline gap-2">
          <span
            className={cn(
              'truncate text-[13px] leading-tight font-semibold',
              card.unseen ? 'text-white' : 'text-white/90'
            )}
          >
            {name}
          </span>
          <span className={cn('shrink-0 text-[11px] leading-tight font-medium', state.tone)}>
            {state.text}
            {since > 0 ? (
              <span className="font-normal text-[color:var(--notch-text-secondary)] tabular-nums">
                {' · '}
                {formatStartedAgo(since, now)}
              </span>
            ) : null}
          </span>
        </span>
        <span
          className={cn('w-full truncate text-[12px] leading-tight', notchDetailTone(detail.kind))}
        >
          {detail.kind === 'location' ? null : (
            <span className="text-[color:var(--notch-text-secondary)]">{card.worktreeName} · </span>
          )}
          {detail.text}
        </span>
      </button>
      <ReviewBadge card={card} />
      {/* Why: on hover or keyboard focus the row trades its chevron for the named actions, so they never crowd the text. */}
      <span className="hidden shrink-0 items-center gap-1.5 group-focus-within:flex group-hover:flex">
        {card.unseen ? (
          <RowAction
            label={translate('auto.components.notchOverlay.NotchOverlayRoot.actionSeen', 'Seen')}
            onClick={() => void window.api.dashboard.ackAgent(card.paneKey)}
          >
            <Check className="size-3" strokeWidth={2.5} aria-hidden />
          </RowAction>
        ) : null}
        <RowAction
          label={translate('auto.components.notchOverlay.NotchOverlayRoot.actionSleep', 'Sleep')}
          onClick={() => void window.api.dashboard.sleepWorkspace({ worktreeId: card.worktreeId })}
        >
          <Moon className="size-3" strokeWidth={2.5} aria-hidden />
        </RowAction>
      </span>
      <ChevronRight
        className="size-3.5 shrink-0 text-[color:var(--notch-text-secondary)] group-focus-within:hidden group-hover:hidden"
        aria-hidden
      />
    </li>
  )
}
