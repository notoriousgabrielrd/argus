import { beforeEach, describe, expect, it } from 'vitest'
import type { CodingGuideStartPayload } from '../../../../shared/coding-guide'
import { useCodingGuideSession } from './coding-guide-session-store'

function payload(id: string, paneKey?: string): CodingGuideStartPayload {
  return {
    worktreeId: 'wt',
    mode: 'watch',
    ...(paneKey ? { paneKey } : {}),
    guide: {
      version: 1,
      id,
      title: id,
      summary: '',
      steps: ['a', 'b'].map((step) => ({
        id: step,
        title: step,
        explanation: '',
        file: `${step}.ts`,
        edit: { kind: 'create', text: '' }
      }))
    }
  }
}

const store = (): ReturnType<typeof useCodingGuideSession.getState> =>
  useCodingGuideSession.getState()
const ids = (): string[] => store().library.map((entry) => entry.payload.guide.id)

describe('coding guide library', () => {
  beforeEach(() => {
    useCodingGuideSession.setState({ session: null, library: [], chooserOpen: false })
  })

  it('arrives quietly, opens on its start screen when asked, and survives being dismissed', () => {
    store().receive(payload('g1'))
    expect(store().session).toBeNull()
    expect(store().open('g1')).toBe(true)
    expect(store().session?.phase).toBe('intro')
    store().shelve()
    expect(store().session).toBeNull()
    expect(ids()).toEqual(['g1'])
    expect(store().open('g1')).toBe(true)
    expect(store().session?.phase).toBe('intro')
  })

  it('remembers progress when a started guide is put away', () => {
    store().receive(payload('g1'))
    store().open('g1')
    store().patch({ phase: 'between-steps', mode: 'type', stepStatuses: ['done', 'pending'] })
    store().shelve()
    store().open('g1')
    expect(store().session).toMatchObject({ phase: 'ready', mode: 'type', stepIndex: 1 })
  })

  it('does not interrupt a step being written when another guide arrives or is opened', () => {
    store().receive(payload('g1'))
    store().open('g1')
    store().patch({ phase: 'playing' })
    store().receive(payload('g2'))
    expect(store().session?.guide.id).toBe('g1')
    expect(ids()).toEqual(['g2', 'g1'])
    expect(store().open('g2')).toBe(false)
    store().patch({ phase: 'between-steps' })
    expect(store().open('g2')).toBe(true)
    expect(store().session?.guide.id).toBe('g2')
  })

  it('puts a corrected script for the open guide straight on screen', () => {
    store().receive(payload('g1'))
    store().open('g1')
    store().patch({ phase: 'between-steps', stepStatuses: ['done', 'pending'] })
    store().receive(payload('g1'))
    expect(store().session).toMatchObject({ phase: 'intro', stepIndex: 0 })
  })

  it('forgets a discarded guide, closing it if it was open', () => {
    store().receive(payload('g1'))
    store().open('g1')
    store().discard('g1')
    expect(store().session).toBeNull()
    expect(ids()).toEqual([])
  })

  it('drops guides whose agent terminal closed, sparing the open one and those sent from no pane', () => {
    store().receive(payload('dead', 'tab-dead:leaf'))
    store().receive(payload('alive', 'tab-alive:leaf'))
    store().receive(payload('no-pane'))
    store().receive(payload('open-dead', 'tab-dead:leaf'))
    store().open('open-dead')
    store().pruneClosedPanes((tabId) => tabId === 'tab-alive')
    expect(ids()).toEqual(['open-dead', 'no-pane', 'alive'])
    store().shelve()
    store().pruneClosedPanes((tabId) => tabId === 'tab-alive')
    expect(ids()).toEqual(['no-pane', 'alive'])
  })
})
