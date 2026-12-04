import { describe, expect, it } from 'vitest'
import { resolvePublishedPaneAgentIdentity } from './published-pane-agent-identity'

describe('resolvePublishedPaneAgentIdentity', () => {
  it('is undefined with no evidence', () => {
    expect(resolvePublishedPaneAgentIdentity({})).toBeUndefined()
  })

  it('ignores values that are not agents', () => {
    expect(
      resolvePublishedPaneAgentIdentity({ liveHookAgents: ['bash', null], launchAgents: ['codex'] })
    ).toBe('codex')
  })

  it('prefers live hook > foreground > launch > done hook', () => {
    const all = {
      liveHookAgents: ['claude'],
      foregroundAgents: ['codex'],
      launchAgents: ['gemini'],
      doneHookAgents: ['grok']
    }
    expect(resolvePublishedPaneAgentIdentity(all)).toBe('claude')
    expect(resolvePublishedPaneAgentIdentity({ ...all, liveHookAgents: [] })).toBe('codex')
    expect(
      resolvePublishedPaneAgentIdentity({ ...all, liveHookAgents: [], foregroundAgents: [null] })
    ).toBe('gemini')
    expect(
      resolvePublishedPaneAgentIdentity({ doneHookAgents: ['grok'], launchAgents: undefined })
    ).toBe('grok')
  })

  it('returns undefined when sources of the same level disagree', () => {
    expect(
      resolvePublishedPaneAgentIdentity({
        liveHookAgents: ['claude', 'codex'],
        launchAgents: ['claude']
      })
    ).toBeUndefined()
  })

  it('accepts repeated agreeing sources at one level', () => {
    expect(resolvePublishedPaneAgentIdentity({ launchAgents: ['codex', 'codex'] })).toBe('codex')
  })
})
