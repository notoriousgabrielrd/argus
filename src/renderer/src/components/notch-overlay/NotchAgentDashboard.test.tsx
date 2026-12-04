// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DashboardCard } from '../../../../shared/dashboard-snapshot'
import { NotchAgentDashboard, notchDashboardHeight } from './NotchAgentDashboard'

function card(paneKey: string, overrides: Partial<DashboardCard> = {}): DashboardCard {
  return {
    paneKey,
    ptyId: null,
    agentType: 'claude',
    bucket: 'working',
    dotState: 'working',
    task: `task ${paneKey}`,
    repoId: 'repo',
    worktreeId: 'wt',
    tabId: `tab-${paneKey}`,
    leafId: null,
    repoName: 'repo',
    worktreeName: 'main',
    startedAt: 0,
    finishedAt: null,
    stateChangedAt: 0,
    unseen: false,
    ...overrides
  }
}

const summary = { attention: 1, working: 1, done: 0, idle: 0, online: 2 }
const rows = [
  card('a', {
    bucket: 'attention',
    dotState: 'blocked',
    askSummary: 'Run the migration?',
    unseen: true
  }),
  card('b', { lastAgentMessage: 'Tests are green', conversationName: 'Cart fix' })
]
const guide = {
  id: 'g1',
  title: 'Fix the cart total',
  worktreeId: 'wt',
  worktreeName: 'main',
  stepCount: 4,
  doneCount: 1,
  active: false
}

describe('NotchAgentDashboard', () => {
  const api = {
    notchOverlay: { revealAgent: vi.fn(), openCodingGuide: vi.fn() },
    dashboard: { ackAgent: vi.fn(), sleepWorkspace: vi.fn() }
  }
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('api', api)
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('shows every agent at once with its state and what it last said or asked', () => {
    render(<NotchAgentDashboard rows={rows} guides={[]} summary={summary} now={0} />)
    expect(screen.getByText('task a')).toBeInTheDocument()
    expect(screen.getByText('Run the migration?')).toBeInTheDocument()
    expect(screen.getByText('Needs you')).toBeInTheDocument()
    // The conversation name identifies a session better than the raw prompt.
    expect(screen.getByText('Cart fix')).toBeInTheDocument()
    expect(screen.getByText('Tests are green')).toBeInTheDocument()
    expect(screen.getByText('1 need you')).toBeInTheDocument()
    expect(screen.queryByText('0 done')).not.toBeInTheDocument()
  })

  it('opens an agent by its row and names the lesser actions', () => {
    render(<NotchAgentDashboard rows={rows} guides={[]} summary={summary} now={0} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open Cart fix in Argus' }))
    expect(api.notchOverlay.revealAgent).toHaveBeenCalledWith(
      expect.objectContaining({ tabId: 'tab-b' })
    )
    // Only the unseen agent offers "Seen"; every agent offers "Sleep".
    fireEvent.click(screen.getByRole('button', { name: 'Seen' }))
    expect(api.dashboard.ackAgent).toHaveBeenCalledWith('a')
    expect(screen.getAllByRole('button', { name: 'Sleep' })).toHaveLength(2)
  })

  it('lists kept coding guides and opens one in the main window on click', () => {
    const { container } = render(
      <NotchAgentDashboard rows={rows} guides={[guide]} summary={summary} now={0} />
    )
    expect(screen.getByText('main · 1 of 4 steps')).toBeInTheDocument()
    fireEvent.click(container.querySelector('[data-notch-coding-guide="g1"]') as HTMLElement)
    expect(api.notchOverlay.openCodingGuide).toHaveBeenCalledWith({ guideId: 'g1' })
  })

  it('shows the empty state when no seat is open', () => {
    render(
      <NotchAgentDashboard
        rows={[]}
        guides={[]}
        summary={{ attention: 0, working: 0, done: 0, idle: 0, online: 0 }}
        now={0}
      />
    )
    expect(screen.getByText('No open seats')).toBeInTheDocument()
  })

  it('is only as tall as its content, and stops growing past four agents and two guides', () => {
    expect(notchDashboardHeight(1, 0)).toBeLessThan(notchDashboardHeight(3, 0))
    expect(notchDashboardHeight(4, 0)).toBe(notchDashboardHeight(9, 0))
    expect(notchDashboardHeight(2, 0)).toBeLessThan(notchDashboardHeight(2, 1))
    expect(notchDashboardHeight(2, 2)).toBe(notchDashboardHeight(2, 5))
  })
})
