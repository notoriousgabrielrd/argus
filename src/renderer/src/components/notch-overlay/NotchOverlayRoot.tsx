import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { translate } from '@/i18n/i18n'
import type { DashboardBucket, DashboardCard } from '../../../../shared/dashboard-snapshot'
import { useDashboardSnapshot } from '../dashboard-popout/useDashboardSnapshot'
import {
  detectNotchOverlayEvent,
  notchAccent,
  selectNotchOverlayRows,
  summarizeNotchOverlayAgents,
  type NotchAccent,
  type NotchOverlaySummary
} from './notch-overlay-agents'
import {
  COLLAPSED_STATUS_LINE_PX,
  EXPANDED_WIDTH_PX,
  notchLayout,
  notchPillPath
} from './notch-shape'
import { NOTCH_DASHBOARD_HEIGHT_PX, NotchAgentDashboard } from './NotchAgentDashboard'
import { NOTCH_EVENT_TOAST_HEIGHT_PX, NotchEventToast } from './NotchEventToast'
import './notch-overlay.css'

const DEFAULT_NOTCH_HEIGHT_PX = 37
// Long enough to read one line, short enough that the menu bar is not held hostage.
const EVENT_TOAST_MS = 4000
const ELAPSED_TICK_MS = 30_000
// DailyNotch collapses 0.4s after the pointer leaves so the resize never flickers under it.
const COLLAPSE_DELAY_MS = 400
// Hover must dwell before the dashboard opens, so a pointer crossing the menu bar doesn't trigger it.
const EXPAND_DELAY_MS = 500

type Phase = 'idle' | 'expanded'

/** Geometry handed over by main via notch.html?bar=<px>&notch=<px>. */
function notchGeometry(): { height: number; width: number } {
  const params = new URLSearchParams(window.location.search)
  const height = Number(params.get('bar'))
  const width = Number(params.get('notch'))
  return {
    height: Number.isFinite(height) && height > 0 ? height : DEFAULT_NOTCH_HEIGHT_PX,
    width: Number.isFinite(width) && width > 0 ? width : 0
  }
}

const DASHBOARD_CHROME_PX = 16
const MIN_DASHBOARD_FIT = 0.5

/** Why: the overlay window is sized by main, so the dashboard shrinks to it rather than clipping when the two disagree (small display, older main process). */
function useDashboardFit(notchHeight: number): number {
  const [fit, setFit] = useState(1)
  useEffect(() => {
    const measure = (): void =>
      setFit(
        Math.max(
          MIN_DASHBOARD_FIT,
          Math.min(
            1,
            window.innerWidth / EXPANDED_WIDTH_PX,
            (window.innerHeight - notchHeight) / (NOTCH_DASHBOARD_HEIGHT_PX + DASHBOARD_CHROME_PX)
          )
        )
      )
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [notchHeight])
  return fit
}

function headline(summary: NotchOverlaySummary, accent: NotchAccent): string {
  if (accent === 'attention') {
    return translate(
      'auto.components.notchOverlay.NotchOverlayRoot.needYou',
      '{{count}} need you',
      {
        count: summary.attention
      }
    )
  }
  if (accent === 'working') {
    return translate('auto.components.notchOverlay.NotchOverlayRoot.working', '{{count}} working', {
      count: summary.working
    })
  }
  return translate('auto.components.notchOverlay.NotchOverlayRoot.idle', 'Idle')
}

/**
 * Root of the macOS notch overlay, after DailyNotch's RootNotchView: a black pill (square
 * top, rounded bottom) that hugs the notch when idle, shows an accent status line under it
 * while agents run, announces an agent that just blocked or finished, and expands on hover into
 * a spotlight on one agent over a tray of every open seat.
 */
export function NotchOverlayRoot(): React.JSX.Element {
  const snapshot = useDashboardSnapshot()
  const [phase, setPhase] = useState<Phase>('idle')
  // Why: the card outlives `toastVisible` so the row doesn't blank out mid-fade.
  const [toastCard, setToastCard] = useState<DashboardCard | null>(null)
  const [toastVisible, setToastVisible] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const previousBuckets = useRef<Map<string, DashboardBucket>>(new Map())
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const collapseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const expandTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const summary = useMemo(() => summarizeNotchOverlayAgents(snapshot), [snapshot])
  const rows = useMemo(() => selectNotchOverlayRows(snapshot), [snapshot])
  const accent = notchAccent(summary)
  const geometry = notchGeometry()
  const notchHeight = geometry.height
  const notchWidth = geometry.width
  const expanded = phase === 'expanded'
  const fit = useDashboardFit(notchHeight)
  const active = accent !== 'idle'
  const showToast = toastVisible && toastCard !== null && !expanded
  // Why: the halo means "an agent is waiting on you" and nothing else, or it stops being a signal.
  const breathe = summary.attention > 0 && !expanded && !showToast

  useEffect(
    () =>
      window.api.notchOverlay.onExpandedChanged((next) => {
        setPhase(next ? 'expanded' : 'idle')
        if (next) {
          setToastVisible(false)
        }
      }),
    []
  )
  useEffect(() => {
    const event = detectNotchOverlayEvent(previousBuckets.current, snapshot)
    previousBuckets.current = new Map(snapshot.cards.map((card) => [card.paneKey, card.bucket]))
    if (!event) {
      return
    }
    setToastCard(event)
    setToastVisible(true)
    if (toastTimer.current) {
      clearTimeout(toastTimer.current)
    }
    toastTimer.current = setTimeout(() => {
      toastTimer.current = null
      setToastVisible(false)
    }, EVENT_TOAST_MS)
  }, [snapshot])
  useEffect(() => {
    if (!expanded) {
      return
    }
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), ELAPSED_TICK_MS)
    return () => clearInterval(timer)
  }, [expanded])
  useEffect(
    () => () => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current)
      }
      if (collapseTimer.current) {
        clearTimeout(collapseTimer.current)
      }
      if (expandTimer.current) {
        clearTimeout(expandTimer.current)
      }
    },
    []
  )

  const handlePointerOver = useCallback(() => {
    if (collapseTimer.current) {
      clearTimeout(collapseTimer.current)
      collapseTimer.current = null
    }
    if (!expanded && !expandTimer.current) {
      expandTimer.current = setTimeout(() => {
        expandTimer.current = null
        void window.api.notchOverlay.setExpanded({ expanded: true })
      }, EXPAND_DELAY_MS)
    }
  }, [expanded])

  const handlePointerLeave = useCallback(() => {
    if (expandTimer.current) {
      clearTimeout(expandTimer.current)
      expandTimer.current = null
    }
    if (!expanded || collapseTimer.current) {
      return
    }
    collapseTimer.current = setTimeout(() => {
      collapseTimer.current = null
      void window.api.notchOverlay.setExpanded({ expanded: false })
    }, COLLAPSE_DELAY_MS)
  }, [expanded])

  const layout = notchLayout({
    notchWidth,
    notchHeight,
    expanded,
    active,
    expandedContentHeight: NOTCH_DASHBOARD_HEIGHT_PX,
    fit,
    toastContentHeight: showToast ? NOTCH_EVENT_TOAST_HEIGHT_PX : undefined
  })
  const pillPath = notchPillPath(layout.width, layout.height, layout.pillCorner)

  return (
    <div className="relative h-screen w-screen select-none">
      <div
        className="notch-surface absolute top-0 left-1/2"
        style={{ width: layout.width, height: layout.height }}
        data-notch-overlay-expanded={expanded ? 'true' : 'false'}
        data-notch-phase={phase}
        data-notch-accent={accent}
        data-notch-active={active ? 'true' : 'false'}
        data-notch-breathe={breathe ? 'true' : 'false'}
        data-notch-toast={showToast ? 'true' : 'false'}
        // Why: while collapsed the window only forwards mousemove, so hover is detected from movement.
        onMouseMove={handlePointerOver}
        onMouseEnter={handlePointerOver}
        onMouseLeave={handlePointerLeave}
      >
        {/* Breathe halo: pulses only while an agent is blocked on the user. */}
        <div className="notch-breathe" aria-hidden="true" />
        <div
          className="notch-pill absolute inset-0 bg-black text-white"
          style={{ clipPath: `path('${pillPath}')` }}
        >
          {/* Collapsed: a status line along the pill's bottom edge — the pill never outgrows the
              menu-bar band, so items beside it and the window below stay visible; details live in
              the hover dashboard. */}
          <div
            className="notch-collapsed absolute inset-x-0 flex items-center justify-center"
            style={{ top: notchHeight - COLLAPSED_STATUS_LINE_PX - 3, height: COLLAPSED_STATUS_LINE_PX }}
            data-visible={!expanded && !showToast && active ? 'true' : 'false'}
            aria-label={headline(summary, accent)}
          >
            <div
              className="h-full w-1/2 rounded-full bg-[color:var(--notch-accent)]"
              data-notch-status-line={accent}
            />
          </div>

          {/* Event: one agent that just blocked or finished */}
          <div
            className="notch-toast absolute inset-x-0 px-3"
            style={{ top: notchHeight + 4, width: layout.width }}
            data-visible={showToast ? 'true' : 'false'}
            role="status"
            aria-live="polite"
          >
            {toastCard ? <NotchEventToast card={toastCard} /> : null}
          </div>

          {/* Expanded: spotlight + tray */}
          <div
            className="notch-dashboard absolute left-0"
            style={{ top: notchHeight + 4 * fit, width: EXPANDED_WIDTH_PX, zoom: fit }}
            data-visible={expanded ? 'true' : 'false'}
          >
            <NotchAgentDashboard rows={rows} summary={summary} now={now} expanded={expanded} />
          </div>
        </div>
      </div>
    </div>
  )
}
