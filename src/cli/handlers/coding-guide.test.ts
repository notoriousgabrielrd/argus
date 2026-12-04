import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const callMock = vi.fn()

vi.mock('../runtime-client', () => {
  class RuntimeClient {
    readonly isRemote = false
    call = callMock
    getCliStatus = vi.fn()
    openOrca = vi.fn()
  }
  class RuntimeClientError extends Error {
    readonly code: string
    constructor(code: string, message: string) {
      super(message)
      this.code = code
    }
  }
  class RuntimeRpcFailureError extends RuntimeClientError {
    readonly response: unknown
    constructor(response: unknown) {
      super('runtime_error', 'runtime_error')
      this.response = response
    }
  }
  return { RuntimeClient, RuntimeClientError, RuntimeRpcFailureError }
})

import { main } from '../index'
import { okFixture, queueFixtures } from '../test-fixtures'

const validGuide = {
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
    }
  ]
}

function writeGuide(content: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), 'guide-cli-'))
  const file = join(dir, 'guide.json')
  writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content))
  return file
}

describe('argus guide start', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    callMock.mockReset()
    process.exitCode = undefined
    vi.stubEnv('ORCA_PANE_KEY', '')
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('sends a valid guide with watch as the default mode', async () => {
    queueFixtures(callMock, okFixture('req_guide', { guideId: 'g1', steps: 1 }))
    await main(
      ['guide', 'start', '--file', writeGuide(validGuide), '--worktree', 'id:wt-1'],
      '/tmp/x'
    )

    expect(callMock).toHaveBeenCalledWith('guide.start', {
      worktree: 'id:wt-1',
      mode: 'watch',
      guide: validGuide
    })
    expect(vi.mocked(console.log).mock.calls[0][0]).toBe('Started watch guide g1 (1 steps).')
  })

  it('sends ORCA_PANE_KEY as paneKey and omits it when absent', async () => {
    const run = async (): Promise<void> => {
      queueFixtures(callMock, okFixture('req_guide', { guideId: 'g1', steps: 1 }))
      await main(
        ['guide', 'start', '--file', writeGuide(validGuide), '--worktree', 'id:wt-1'],
        '/tmp/x'
      )
    }
    vi.stubEnv('ORCA_PANE_KEY', 'tab-1:leaf-1')
    await run()
    expect(callMock.mock.calls.at(-1)?.[1]).toMatchObject({ paneKey: 'tab-1:leaf-1' })

    vi.stubEnv('ORCA_PANE_KEY', '')
    await run()
    expect(callMock.mock.calls.at(-1)?.[1]).not.toHaveProperty('paneKey')
  })

  it('passes --mode type through', async () => {
    queueFixtures(callMock, okFixture('req_guide', { guideId: 'g1', steps: 1 }))
    await main(
      [
        'guide',
        'start',
        '--file',
        writeGuide(validGuide),
        '--mode',
        'type',
        '--worktree',
        'id:wt-1'
      ],
      '/tmp/x'
    )
    expect(callMock).toHaveBeenCalledWith('guide.start', expect.objectContaining({ mode: 'type' }))
  })

  it('rejects an invalid guide per path without calling the runtime', async () => {
    const bad = {
      ...validGuide,
      steps: [{ ...validGuide.steps[0], file: '../x.ts' }]
    }
    await main(['guide', 'start', '--file', writeGuide(bad), '--worktree', 'id:wt-1'], '/tmp/x')

    expect(callMock).not.toHaveBeenCalled()
    expect(process.exitCode).toBe(1)
    const err = vi.mocked(console.error).mock.calls.flat().join('\n')
    expect(err).toContain('steps.0.file')
  })

  it('rejects malformed JSON without calling the runtime', async () => {
    await main(['guide', 'start', '--file', writeGuide('{nope'), '--worktree', 'id:wt-1'], '/tmp/x')
    expect(callMock).not.toHaveBeenCalled()
    expect(process.exitCode).toBe(1)
    expect(vi.mocked(console.error).mock.calls.flat().join('\n')).toContain('not valid JSON')
  })

  it('rejects an unknown --mode', async () => {
    await main(
      [
        'guide',
        'start',
        '--file',
        writeGuide(validGuide),
        '--mode',
        'fast',
        '--worktree',
        'id:wt-1'
      ],
      '/tmp/x'
    )
    expect(callMock).not.toHaveBeenCalled()
    expect(process.exitCode).toBe(1)
  })
})
