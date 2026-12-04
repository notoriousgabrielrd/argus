import React from 'react'
import { ChevronRight, Code } from 'lucide-react'
import { cn } from '@/lib/utils'
import { translate } from '@/i18n/i18n'
import type { DashboardCard, DashboardCodingGuide } from '../../../../shared/dashboard-snapshot'
import type { NotchOverlaySummary } from './notch-overlay-agents'
import { NOTCH_AGENT_ROW_HEIGHT_PX, NotchAgentRow } from './NotchAgentRow'

const HEADER_HEIGHT_PX = 18
const HEADER_GAP_PX = 8
const ROW_GAP_PX = 4
// Past this the list scrolls: the panel must stay a glance, not a second window.
const MAX_VISIBLE_AGENTS = 4
const SECTION_GAP_PX = 12
const GUIDE_ROW_HEIGHT_PX = 32
const MAX_VISIBLE_GUIDES = 2

function listHeight(count: number, max: number, rowHeight: number): number {
  const visible = Math.min(Math.max(count, 1), max)
  return visible * rowHeight + (visible - 1) * ROW_GAP_PX
}

/** Everything between the notch and the pill's bottom padding: only as tall as what there is to show. */
export function notchDashboardHeight(agentCount: number, guideCount: number): number {
  const agents =
    HEADER_HEIGHT_PX +
    HEADER_GAP_PX +
    listHeight(agentCount, MAX_VISIBLE_AGENTS, NOTCH_AGENT_ROW_HEIGHT_PX)
  if (guideCount === 0) {
    return agents
  }
  return (
    agents +
    SECTION_GAP_PX +
    HEADER_HEIGHT_PX +
    HEADER_GAP_PX +
    listHeight(guideCount, MAX_VISIBLE_GUIDES, GUIDE_ROW_HEIGHT_PX)
  )
}

function SectionHeader({
  title,
  children
}: {
  title: string
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div
      className="flex items-center justify-between gap-3 px-1"
      style={{ height: HEADER_HEIGHT_PX }}
    >
      <span className="text-[11px] font-semibold tracking-[0.05em] text-[color:var(--notch-text-secondary)] uppercase">
        {title}
      </span>
      {children}
    </div>
  )
}

function SummaryCounts({ summary }: { summary: NotchOverlaySummary }): React.JSX.Element {
  const parts = [
    {
      key: 'attention',
      count: summary.attention,
      tone: 'text-[color:var(--notch-danger)] font-medium',
      text: translate(
        'auto.components.notchOverlay.NotchOverlayRoot.needYou',
        '{{count}} need you',
        {
          count: summary.attention
        }
      )
    },
    {
      key: 'working',
      count: summary.working,
      tone: 'text-white/90',
      text: translate(
        'auto.components.notchOverlay.NotchOverlayRoot.working',
        '{{count}} working',
        {
          count: summary.working
        }
      )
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
    <span className="flex min-w-0 items-center gap-1.5 truncate text-[11px] text-[color:var(--notch-text-secondary)] tabular-nums">
      {parts.map((part, index) => (
        <React.Fragment key={part.key}>
          {index > 0 ? <span aria-hidden="true">·</span> : null}
          <span className={part.tone}>{part.text}</span>
        </React.Fragment>
      ))}
    </span>
  )
}

function GuideRow({ guide }: { guide: DashboardCodingGuide }): React.JSX.Element {
  return (
    <li className="shrink-0">
      <button
        type="button"
        onClick={() => void window.api.notchOverlay.openCodingGuide({ guideId: guide.id })}
        className={cn(
          'notch-panel-row flex w-full items-center gap-2.5 pr-2 pl-2.5 text-left focus-visible:outline-none',
          guide.active && 'ring-1 ring-[color:var(--notch-info)]'
        )}
        style={{ height: GUIDE_ROW_HEIGHT_PX }}
        data-notch-coding-guide={guide.id}
      >
        <Code className="size-3.5 shrink-0 text-[color:var(--notch-info)]" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-white/90">
          {guide.title}
        </span>
        <span className="shrink-0 truncate text-[11px] text-[color:var(--notch-text-secondary)] tabular-nums">
          {guide.worktreeName ? `${guide.worktreeName} · ` : ''}
          {guide.doneCount === 0
            ? translate('auto.components.notchOverlay.NotchOverlayRoot.guideNew', 'not started')
            : translate(
                'auto.components.notchOverlay.NotchOverlayRoot.guideProgress',
                '{{done}} of {{total}} steps',
                { done: guide.doneCount, total: guide.stepCount }
              )}
        </span>
        <ChevronRight
          className="size-3.5 shrink-0 text-[color:var(--notch-text-secondary)]"
          aria-hidden
        />
      </button>
    </li>
  )
}

/** Expanded panel: every agent in one readable list, most urgent first, then the coding guides waiting to be opened. */
export function NotchAgentDashboard({
  rows,
  guides,
  summary,
  now
}: {
  rows: DashboardCard[]
  guides: DashboardCodingGuide[]
  summary: NotchOverlaySummary
  now: number
}): React.JSX.Element {
  return (
    <div className="flex flex-col px-4" style={{ gap: SECTION_GAP_PX }}>
      <section className="flex flex-col" style={{ gap: HEADER_GAP_PX }}>
        <SectionHeader
          title={translate('auto.components.notchOverlay.NotchOverlayRoot.agents', 'Agents')}
        >
          <SummaryCounts summary={summary} />
        </SectionHeader>
        {rows.length === 0 ? (
          <p
            className="notch-panel-row flex items-center px-3 text-[12px] text-[color:var(--notch-text-secondary)]"
            style={{ height: NOTCH_AGENT_ROW_HEIGHT_PX }}
          >
            {translate('auto.components.notchOverlay.NotchOverlayRoot.noAgents', 'No open seats')}
          </p>
        ) : (
          <ul
            className="notch-scroll scrollbar-sleek flex flex-col overflow-y-auto"
            style={{
              gap: ROW_GAP_PX,
              height: listHeight(rows.length, MAX_VISIBLE_AGENTS, NOTCH_AGENT_ROW_HEIGHT_PX)
            }}
          >
            {rows.map((card) => (
              <NotchAgentRow key={card.paneKey} card={card} now={now} />
            ))}
          </ul>
        )}
      </section>
      {guides.length > 0 ? (
        <section className="flex flex-col" style={{ gap: HEADER_GAP_PX }}>
          <SectionHeader
            title={translate(
              'auto.components.notchOverlay.NotchOverlayRoot.guides',
              'Coding guides'
            )}
          />
          <ul
            className="notch-scroll scrollbar-sleek flex flex-col overflow-y-auto"
            style={{
              gap: ROW_GAP_PX,
              height: listHeight(guides.length, MAX_VISIBLE_GUIDES, GUIDE_ROW_HEIGHT_PX)
            }}
          >
            {guides.map((guide) => (
              <GuideRow key={guide.id} guide={guide} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
