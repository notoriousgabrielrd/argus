// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { DashboardCard } from '../../../../shared/dashboard-snapshot'
import { NotchAgentDashboard } from './NotchAgentDashboard'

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
    tabId: 'tab',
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
  card('a', { bucket: 'attention', dotState: 'blocked', askSummary: 'Run the migration?' }),
  card('b', { lastAgentMessage: 'Tests are green' })
]

function spotlightKey(container: HTMLElement): string | null | undefined {
  return container.querySelector('[data-notch-spotlight]')?.getAttribute('data-notch-spotlight')
}

describe('NotchAgentDashboard', () => {
  afterEach(cleanup)

  it('spotlights the first row with its pending question and counts only non-empty buckets', () => {
    const { container } = render(
      <NotchAgentDashboard rows={rows} summary={summary} now={0} expanded />
    )
    expect(spotlightKey(container)).toBe('a')
    expect(screen.getByText('Run the migration?')).toBeInTheDocument()
    expect(screen.getByText('1 need you')).toBeInTheDocument()
    expect(screen.queryByText('0 done')).not.toBeInTheDocument()
  })

  it('moves the spotlight to a clicked tile and resets it when the panel closes', () => {
    const { container, rerender } = render(
      <NotchAgentDashboard rows={rows} summary={summary} now={0} expanded />
    )
    fireEvent.click(container.querySelector('[data-notch-agent-tile="b"]') as HTMLElement)
    expect(spotlightKey(container)).toBe('b')
    expect(screen.getByText('Tests are green')).toBeInTheDocument()

    rerender(<NotchAgentDashboard rows={rows} summary={summary} now={0} expanded={false} />)
    expect(spotlightKey(container)).toBe('a')
  })

  it('shows the empty state when no seat is open', () => {
    render(
      <NotchAgentDashboard
        rows={[]}
        summary={{ attention: 0, working: 0, done: 0, idle: 0, online: 0 }}
        now={0}
        expanded
      />
    )
    expect(screen.getByText('No open seats')).toBeInTheDocument()
  })
})
