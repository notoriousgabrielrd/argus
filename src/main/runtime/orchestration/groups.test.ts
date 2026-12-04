import { describe, expect, it } from 'vitest'
import { isGroupAddress, resolveGroupAddress } from './groups'
import type { RuntimeTerminalSummary } from '../../../shared/runtime-types'

function makeSummary(
  handle: string,
  opts: Partial<RuntimeTerminalSummary> = {}
): RuntimeTerminalSummary {
  return {
    handle,
    ptyId: opts.ptyId ?? handle,
    worktreeId: opts.worktreeId ?? 'wt_default',
    worktreePath: opts.worktreePath ?? '/tmp/wt',
    branch: opts.branch ?? 'main',
    tabId: opts.tabId ?? 'tab_1',
    leafId: opts.leafId ?? handle,
    title: opts.title ?? null,
    connected: opts.connected ?? true,
    writable: opts.writable ?? true,
    lastOutputAt: opts.lastOutputAt ?? null,
    preview: opts.preview ?? '',
    ...(opts.agentIdentity ? { agentIdentity: opts.agentIdentity } : {})
  }
}

const noStatus = () => null

describe('isGroupAddress', () => {
  it('returns true for @-prefixed addresses', () => {
    expect(isGroupAddress('@all')).toBe(true)
    expect(isGroupAddress('@idle')).toBe(true)
    expect(isGroupAddress('@claude')).toBe(true)
    expect(isGroupAddress('@droid')).toBe(true)
    expect(isGroupAddress('@grok')).toBe(true)
    expect(isGroupAddress('@cursor')).toBe(true)
    expect(isGroupAddress('@worktree:wt_1')).toBe(true)
  })

  it('returns false for regular handles', () => {
    expect(isGroupAddress('term_abc')).toBe(false)
    expect(isGroupAddress('coordinator')).toBe(false)
    expect(isGroupAddress('')).toBe(false)
  })
})

describe('resolveGroupAddress', () => {
  it('returns the address as-is for non-group addresses', () => {
    const result = resolveGroupAddress('term_b', 'term_a', [], noStatus)
    expect(result).toEqual(['term_b'])
  })

  describe('@all', () => {
    it('returns all terminals except sender', () => {
      const terminals = [makeSummary('term_a'), makeSummary('term_b'), makeSummary('term_c')]
      const result = resolveGroupAddress('@all', 'term_a', terminals, noStatus)
      expect(result).toEqual(['term_b', 'term_c'])
    })

    it('returns empty when sender is the only terminal', () => {
      const terminals = [makeSummary('term_a')]
      const result = resolveGroupAddress('@all', 'term_a', terminals, noStatus)
      expect(result).toEqual([])
    })
  })

  describe('@idle', () => {
    it('returns only idle terminals', () => {
      const terminals = [makeSummary('term_a'), makeSummary('term_b'), makeSummary('term_c')]
      const getStatus = (h: string) => (h === 'term_b' ? 'idle' : 'busy')
      const result = resolveGroupAddress('@idle', 'term_a', terminals, getStatus)
      expect(result).toEqual(['term_b'])
    })

    it('excludes sender even if idle', () => {
      const terminals = [makeSummary('term_a'), makeSummary('term_b')]
      const getStatus = () => 'idle'
      const result = resolveGroupAddress('@idle', 'term_a', terminals, getStatus)
      expect(result).toEqual(['term_b'])
    })
  })

  describe('@worktree:<id>', () => {
    it('returns terminals in the specified worktree', () => {
      const terminals = [
        makeSummary('term_a', { worktreeId: 'wt_1' }),
        makeSummary('term_b', { worktreeId: 'wt_1' }),
        makeSummary('term_c', { worktreeId: 'wt_2' })
      ]
      const result = resolveGroupAddress('@worktree:wt_1', 'term_a', terminals, noStatus)
      expect(result).toEqual(['term_b'])
    })

    it('returns empty for nonexistent worktree', () => {
      const terminals = [makeSummary('term_a', { worktreeId: 'wt_1' })]
      const result = resolveGroupAddress('@worktree:wt_99', 'term_a', terminals, noStatus)
      expect(result).toEqual([])
    })
  })

  describe('agent name groups', () => {
    const agentTerminals = [
      makeSummary('term_a', { agentIdentity: 'claude' }),
      makeSummary('term_b', { agentIdentity: 'claude' }),
      makeSummary('term_c', { agentIdentity: 'codex' })
    ]

    it.each([
      ['@claude', 'claude'],
      ['@openclaude', 'openclaude'],
      ['@codex', 'codex'],
      ['@opencode', 'opencode'],
      ['@mimo', 'mimo-code'],
      ['@gemini', 'gemini'],
      ['@droid', 'droid'],
      ['@grok', 'grok'],
      ['@cursor', 'cursor']
    ] as const)('%s matches panes whose identity is %s', (group, agent) => {
      const terminals = [
        makeSummary('hit', { agentIdentity: agent }),
        makeSummary('miss', { agentIdentity: agent === 'claude' ? 'codex' : 'claude' })
      ]
      expect(resolveGroupAddress(group, 'sender', terminals, noStatus)).toEqual(['hit'])
    })

    it('excludes the sender', () => {
      expect(resolveGroupAddress('@claude', 'term_a', agentTerminals, noStatus)).toEqual(['term_b'])
    })

    it('is case-insensitive for the group address', () => {
      expect(resolveGroupAddress('@Claude', 'term_a', agentTerminals, noStatus)).toEqual(['term_b'])
    })

    it('does not deliver to another agent whose title mentions the group agent', () => {
      const terminals = [
        makeSummary('grok_pane', {
          agentIdentity: 'grok',
          title: 'Switch Claude and Codex off for this task'
        })
      ]
      expect(resolveGroupAddress('@claude', 'sender', terminals, noStatus)).toEqual([])
      expect(resolveGroupAddress('@codex', 'sender', terminals, noStatus)).toEqual([])
    })

    it('does not deliver to a pane without identity even when its title names the agent', () => {
      const terminals = [
        makeSummary('shell', { title: 'claude' }),
        makeSummary('shell2', { title: 'review the claude fix' })
      ]
      expect(resolveGroupAddress('@claude', 'sender', terminals, noStatus)).toEqual([])
    })

    it('does not mix openclaude into @claude', () => {
      const terminals = [makeSummary('oc', { agentIdentity: 'openclaude' })]
      expect(resolveGroupAddress('@claude', 'sender', terminals, noStatus)).toEqual([])
    })

    it('keeps @all, @idle and @worktree: independent of identity', () => {
      const terminals = [
        makeSummary('x', { worktreeId: 'wt_1' }),
        makeSummary('y', { worktreeId: 'wt_2', agentIdentity: 'codex' })
      ]
      expect(resolveGroupAddress('@all', 'sender', terminals, noStatus)).toEqual(['x', 'y'])
      expect(resolveGroupAddress('@idle', 'sender', terminals, () => 'idle')).toEqual(['x', 'y'])
      expect(resolveGroupAddress('@worktree:wt_1', 'sender', terminals, noStatus)).toEqual(['x'])
    })
  })

  describe('unknown groups', () => {
    it('returns empty for unrecognized group', () => {
      const terminals = [makeSummary('term_a'), makeSummary('term_b')]
      const result = resolveGroupAddress('@unknown', 'term_a', terminals, noStatus)
      expect(result).toEqual([])
    })
  })
})
