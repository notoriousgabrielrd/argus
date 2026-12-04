import { describe, expect, it, vi } from 'vitest'
import { OrchestrationError } from './orchestration-error'
import { isSeatRecipient, resolveSeatRecipient } from './seat-recipient'

function runtimeRejecting(message: string) {
  return { resolveTerminalSeatForSender: vi.fn().mockRejectedValue(new Error(message)) }
}

describe('seat recipients', () => {
  it('recognizes only seat: selectors', () => {
    expect(isSeatRecipient('seat:ENGINEER')).toBe(true)
    expect(isSeatRecipient('@claude')).toBe(false)
    expect(isSeatRecipient('term_abc')).toBe(false)
    expect(isSeatRecipient(undefined)).toBe(false)
  })

  it('resolves to the handle of the seat occupant, from the sender', async () => {
    const runtime = {
      resolveTerminalSeatForSender: vi
        .fn()
        .mockResolvedValue({ handle: 'term_x', seat: 'ENGINEER' })
    }
    await expect(resolveSeatRecipient(runtime, 'seat:engineer', 'term_me')).resolves.toBe('term_x')
    expect(runtime.resolveTerminalSeatForSender).toHaveBeenCalledWith('ENGINEER', 'term_me')
  })

  it.each([
    ['seat_not_assigned:ENGINEER', 'seat_not_assigned'],
    ['unknown_project_agent:ENGINEER:AUDITOR', 'seat_unknown'],
    ['no_project_agents:/x', 'seat_unknown'],
    ['sender_terminal_unresolved', 'invalid_argument']
  ])('maps %s to a typed %s error', async (message, code) => {
    const failure = resolveSeatRecipient(runtimeRejecting(message), 'seat:ENGINEER', 'term_me')
    await expect(failure).rejects.toBeInstanceOf(OrchestrationError)
    await expect(failure).rejects.toMatchObject({ code })
  })

  it('rejects a malformed seat name instead of treating it as a handle', async () => {
    await expect(
      resolveSeatRecipient(runtimeRejecting('x'), 'seat:not valid!', 'term_me')
    ).rejects.toMatchObject({ code: 'invalid_argument' })
  })
})
