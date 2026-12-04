import {
  InvalidSeatNameError,
  parseSeatSelector,
  SEAT_SELECTOR_PREFIX
} from '../../../shared/argus/terminal-seat'
import type { RuntimeTerminalSeatResolve } from '../../../shared/runtime-types'
import { OrchestrationError } from './orchestration-error'

type SeatResolver = {
  resolveTerminalSeatForSender(
    seatName: string,
    senderHandle: string
  ): Promise<RuntimeTerminalSeatResolve>
}

export function isSeatRecipient(to: string | undefined): to is string {
  return typeof to === 'string' && to.startsWith(SEAT_SELECTOR_PREFIX)
}

// Why: a seat that cannot be resolved must fail loudly — falling through would store the
// literal `seat:X` as a handle and the message would never reach anyone.
export async function resolveSeatRecipient(
  runtime: SeatResolver,
  to: string,
  from: string
): Promise<string> {
  let seat: string | null
  try {
    seat = parseSeatSelector(to)
  } catch (error) {
    if (error instanceof InvalidSeatNameError) {
      throw new OrchestrationError('invalid_argument', error.message)
    }
    throw error
  }
  if (seat === null) {
    return to
  }
  try {
    return (await runtime.resolveTerminalSeatForSender(seat, from)).handle
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.startsWith('seat_not_assigned:')) {
      throw new OrchestrationError(
        'seat_not_assigned',
        `Seat ${seat} is vacant in the sender's workspace. Staff it first; no message was sent.`
      )
    }
    if (message.startsWith('unknown_project_agent:') || message.startsWith('no_project_agents:')) {
      throw new OrchestrationError(
        'seat_unknown',
        `Seat ${seat} is not defined by this project (${message}). No message was sent.`
      )
    }
    if (message === 'sender_terminal_unresolved') {
      throw new OrchestrationError(
        'invalid_argument',
        `Cannot resolve ${to}: the sender terminal "${from}" is unknown, so its workspace is too.`
      )
    }
    throw error
  }
}
