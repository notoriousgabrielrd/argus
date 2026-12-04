import { describe, expect, it, vi } from 'vitest'
import { RpcDispatcher } from '../dispatcher'
import type { RpcRequest } from '../core'
import type { OrcaRuntimeService } from '../../orca-runtime'
import { CODING_GUIDE_METHODS } from './coding-guide'
import { ALL_RPC_METHODS } from './index'

const guide = {
  version: 1,
  id: 'g1',
  title: 'Add greet',
  summary: 's',
  steps: [
    {
      id: 's1',
      title: 'Create',
      explanation: 'why',
      file: 'src/a.ts',
      edit: { kind: 'create', text: 'x' }
    },
    {
      id: 's2',
      title: 'Edit',
      explanation: 'why',
      file: 'src/a.ts',
      edit: { kind: 'edit', oldText: 'x', newText: 'y' }
    }
  ]
}

function makeRequest(params?: unknown): RpcRequest {
  return { id: 'req-1', authToken: 'tok', method: 'guide.start', params }
}

function setup() {
  const startCodingGuide = vi.fn().mockResolvedValue({ guideId: 'g1', steps: 2 })
  const runtime = {
    getRuntimeId: () => 'rt',
    startCodingGuide
  } as unknown as OrcaRuntimeService
  return {
    startCodingGuide,
    dispatcher: new RpcDispatcher({ runtime, methods: CODING_GUIDE_METHODS })
  }
}

describe('guide.start RPC', () => {
  it('is registered in ALL_RPC_METHODS', () => {
    expect(ALL_RPC_METHODS.some((m) => m.name === 'guide.start')).toBe(true)
  })

  it('forwards a valid guide to the runtime', async () => {
    const { dispatcher, startCodingGuide } = setup()
    const response = await dispatcher.dispatch(
      makeRequest({ worktree: 'id:wt-1', mode: 'type', guide })
    )
    expect(startCodingGuide).toHaveBeenCalledWith('id:wt-1', 'type', guide, undefined)
    expect(response).toMatchObject({
      ok: true,
      result: { guideId: 'g1', steps: 2 }
    })
  })

  it('forwards a valid paneKey and rejects an empty or oversized one', async () => {
    const { dispatcher, startCodingGuide } = setup()
    await dispatcher.dispatch(
      makeRequest({ worktree: 'id:wt-1', mode: 'watch', guide, paneKey: 'tab-1:leaf-1' })
    )
    expect(startCodingGuide).toHaveBeenCalledWith('id:wt-1', 'watch', guide, 'tab-1:leaf-1')

    startCodingGuide.mockClear()
    for (const paneKey of ['', 'x'.repeat(257)]) {
      const response = await dispatcher.dispatch(
        makeRequest({ worktree: 'id:wt-1', mode: 'watch', guide, paneKey })
      )
      expect(response).toMatchObject({ ok: false })
    }
    expect(startCodingGuide).not.toHaveBeenCalled()
  })

  it('rejects an invalid guide without reaching the runtime', async () => {
    const { dispatcher, startCodingGuide } = setup()
    const bad = {
      ...guide,
      steps: [{ ...guide.steps[0], file: '../escape.ts' }]
    }
    const response = await dispatcher.dispatch(
      makeRequest({ worktree: 'id:wt-1', mode: 'watch', guide: bad })
    )
    expect(response).toMatchObject({ ok: false })
    expect(startCodingGuide).not.toHaveBeenCalled()
  })

  it('rejects an unknown mode', async () => {
    const { dispatcher, startCodingGuide } = setup()
    const response = await dispatcher.dispatch(
      makeRequest({ worktree: 'id:wt-1', mode: 'fast', guide })
    )
    expect(response).toMatchObject({ ok: false })
    expect(startCodingGuide).not.toHaveBeenCalled()
  })
})
