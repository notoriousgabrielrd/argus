import { describe, expect, it, vi } from 'vitest'
import { OrcaRuntimeService } from './orca-runtime'
import { CodingGuideSchema } from '../../shared/coding-guide'

describe('OrcaRuntimeService.startCodingGuide', () => {
  const guide = CodingGuideSchema.parse({
    version: 1,
    id: 'g1',
    title: 't',
    summary: '',
    steps: [
      {
        id: 's',
        title: 't',
        explanation: '',
        file: 'a.ts',
        edit: { kind: 'create', text: 'x' }
      }
    ]
  })

  function makeRuntime(notifier: unknown) {
    const runtime = Object.create(OrcaRuntimeService.prototype) as OrcaRuntimeService
    Object.assign(runtime, {
      notifier,
      resolveRuntimeFileTarget: vi.fn().mockResolvedValue({ worktree: { id: 'wt-1' } })
    })
    return runtime
  }

  it('sends the resolved worktree id with the payload to the renderer', async () => {
    const startCodingGuide = vi.fn()
    const result = await makeRuntime({ startCodingGuide }).startCodingGuide(
      'id:wt-1',
      'watch',
      guide
    )
    expect(startCodingGuide).toHaveBeenCalledWith({
      worktreeId: 'wt-1',
      mode: 'watch',
      guide
    })
    expect(result).toEqual({ guideId: 'g1', steps: 1 })
  })

  it('includes paneKey in the payload only when given', async () => {
    const startCodingGuide = vi.fn()
    await makeRuntime({ startCodingGuide }).startCodingGuide('id:wt-1', 'type', guide, 'tab:leaf')
    expect(startCodingGuide).toHaveBeenCalledWith({
      worktreeId: 'wt-1',
      paneKey: 'tab:leaf',
      mode: 'type',
      guide
    })
  })

  it('fails when no renderer is attached', async () => {
    await expect(makeRuntime(null).startCodingGuide('id:wt-1', 'watch', guide)).rejects.toThrow(
      'renderer_unavailable'
    )
  })
})
