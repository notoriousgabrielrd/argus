import React from 'react'
import { AgentStateDot } from '@/components/AgentStateDot'
import { AgentIcon } from '@/lib/agent-catalog'
import { agentTypeToIconAgent } from '@/lib/agent-status'
import { cn } from '@/lib/utils'
import type { DashboardCard } from '../../../../shared/dashboard-snapshot'
import { notchRowDetail } from './notch-overlay-agents'
import { notchDetailTone, notchStateLabel } from './notch-agent-state-label'

export const NOTCH_EVENT_TOAST_HEIGHT_PX = 40

/** Passive one-row announcement; the window is click-through here, so hovering opens the dashboard for actions. */
export function NotchEventToast({ card }: { card: DashboardCard }): React.JSX.Element {
  const detail = notchRowDetail(card)
  const state = notchStateLabel(card.bucket)
  return (
    <div className="flex items-center gap-2 px-2" style={{ height: NOTCH_EVENT_TOAST_HEIGHT_PX }}>
      <AgentStateDot state={card.dotState} />
      <AgentIcon agent={agentTypeToIconAgent(card.agentType)} size={13} />
      <div className="flex min-w-0 flex-1 flex-col items-start">
        <span className="w-full truncate text-[11px] font-semibold leading-tight text-white">
          {card.task || card.worktreeName}
        </span>
        <span
          className={cn('w-full truncate text-[9px] leading-tight', notchDetailTone(detail.kind))}
        >
          {detail.kind === 'location' ? null : (
            <span className="text-[color:var(--notch-text-secondary)]">
              {card.worktreeName} ·{' '}
            </span>
          )}
          {detail.text}
        </span>
      </div>
      <span className={cn('shrink-0 text-[10px] font-semibold', state.tone)}>{state.text}</span>
    </div>
  )
}
