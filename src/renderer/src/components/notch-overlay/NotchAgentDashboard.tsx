import React, { useEffect, useState } from 'react'
import { AgentStateDot } from '@/components/AgentStateDot'
import { AgentIcon } from '@/lib/agent-catalog'
import { agentTypeToIconAgent } from '@/lib/agent-status'
import { cn } from '@/lib/utils'
import { translate } from '@/i18n/i18n'
import type { DashboardCard } from '../../../../shared/dashboard-snapshot'
import type { NotchOverlaySummary } from './notch-overlay-agents'
import { NOTCH_SPOTLIGHT_HEIGHT_PX, NotchAgentSpotlight } from './NotchAgentSpotlight'

const SECTION_GAP_PX = 10
const TRAY_PADDING_TOP_PX = 8
const COUNTS_HEIGHT_PX = 14
const COUNTS_GAP_PX = 5
// Why: a scroll container clips both axes, so the state badge and selection ring need room inside it.
const TRAY_INSET_PX = 3
const TILE_ICON_PX = 44
const TILE_LABEL_HEIGHT_PX = 14
const TILE_GAP_PX = 5
const TRAY_HEIGHT_PX = TILE_ICON_PX + TILE_GAP_PX + TILE_LABEL_HEIGHT_PX
/** Everything between the notch and the pill's bottom padding. */
export const NOTCH_DASHBOARD_HEIGHT_PX =
  NOTCH_SPOTLIGHT_HEIGHT_PX +
  SECTION_GAP_PX +
  TRAY_PADDING_TOP_PX +
  COUNTS_HEIGHT_PX +
  COUNTS_GAP_PX +
  TRAY_INSET_PX +
  TRAY_HEIGHT_PX

function SummaryCounts({ summary }: { summary: NotchOverlaySummary }): React.JSX.Element {
  const parts = [
    {
      key: 'attention',
      count: summary.attention,
      tone: 'text-[color:var(--notch-danger)]',
      text: translate('auto.components.notchOverlay.NotchOverlayRoot.needYou', '{{count}} need you', {
        count: summary.attention
      })
    },
    {
      key: 'working',
      count: summary.working,
      tone: 'text-white/90',
      text: translate('auto.components.notchOverlay.NotchOverlayRoot.working', '{{count}} working', {
        count: summary.working
      })
    },
    {
      key: 'done',
      count: summary.done,
      tone: '',
      text: translate('auto.components.notchOverlay.NotchOverlayRoot.done', '{{count}} done', {
        count: summary.done
      })
    },
    {
      key: 'idle',
      count: summary.idle,
      tone: '',
      text: translate('auto.components.notchOverlay.NotchOverlayRoot.idleCount', '{{count}} idle', {
        count: summary.idle
      })
    }
  ].filter((part) => part.count > 0)
  return (
    <div
      className="flex items-center gap-1.5 truncate text-[11px] leading-none text-[color:var(--notch-text-secondary)] tabular-nums"
      style={{ height: COUNTS_HEIGHT_PX }}
    >
      {parts.map((part, index) => (
        <React.Fragment key={part.key}>
          {index > 0 ? <span aria-hidden="true">·</span> : null}
          <span className={part.tone}>{part.text}</span>
        </React.Fragment>
      ))}
    </div>
  )
}

function AgentTile({
  card,
  selected,
  onSelect
}: {
  card: DashboardCard
  selected: boolean
  onSelect: () => void
}): React.JSX.Element {
  const label = card.task || card.worktreeName
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      title={label}
      className="flex w-16 shrink-0 flex-col items-center focus-visible:outline-none"
      style={{ gap: TILE_GAP_PX }}
      data-notch-agent-tile={card.paneKey}
    >
      <span
        className={cn(
          'notch-panel-row relative flex items-center justify-center',
          selected && 'ring-1 ring-[color:var(--notch-accent)]'
        )}
        style={{ width: TILE_ICON_PX, height: TILE_ICON_PX }}
      >
        <AgentIcon agent={agentTypeToIconAgent(card.agentType)} size={22} />
        <span className="absolute -top-0.5 -right-0.5 flex">
          <AgentStateDot state={card.dotState} />
        </span>
      </span>
      <span
        className={cn(
          'w-full truncate text-center text-[10px]',
          selected ? 'text-white' : 'text-[color:var(--notch-text-secondary)]'
        )}
        style={{ lineHeight: `${TILE_LABEL_HEIGHT_PX}px` }}
      >
        {label}
      </span>
    </button>
  )
}

/** Expanded panel: one agent in the spotlight, every other seat one click away in the tray. */
export function NotchAgentDashboard({
  rows,
  summary,
  now,
  expanded
}: {
  rows: DashboardCard[]
  summary: NotchOverlaySummary
  now: number
  expanded: boolean
}): React.JSX.Element {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  // Why: each open starts on the agent that most needs the user, not on a stale pick.
  useEffect(() => {
    if (!expanded) {
      setSelectedKey(null)
    }
  }, [expanded])
  const spotlight = rows.find((card) => card.paneKey === selectedKey) ?? rows[0]

  if (!spotlight) {
    return (
      <div
        className="flex items-center justify-center text-[13px] text-[color:var(--notch-text-secondary)]"
        style={{ height: NOTCH_DASHBOARD_HEIGHT_PX }}
      >
        {translate('auto.components.notchOverlay.NotchOverlayRoot.noAgents', 'No open seats')}
      </div>
    )
  }
  return (
    <div className="flex flex-col" style={{ gap: SECTION_GAP_PX }}>
      <div className="px-5">
        <NotchAgentSpotlight card={spotlight} now={now} />
      </div>
      <div
        className="notch-tray flex flex-col px-5 pb-3"
        style={{ paddingTop: TRAY_PADDING_TOP_PX, gap: COUNTS_GAP_PX }}
      >
        <SummaryCounts summary={summary} />
        <div
          className="notch-scroll flex gap-2.5 overflow-x-auto"
          style={{
            height: TRAY_HEIGHT_PX + TRAY_INSET_PX,
            paddingTop: TRAY_INSET_PX,
            paddingInline: TRAY_INSET_PX,
            marginInline: -TRAY_INSET_PX
          }}
        >
          {rows.map((card) => (
            <AgentTile
              key={card.paneKey}
              card={card}
              selected={card.paneKey === spotlight.paneKey}
              onSelect={() => setSelectedKey(card.paneKey)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
