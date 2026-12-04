import { isTuiAgent } from './tui-agent-config'
import type { TuiAgent } from './types'

type AgentCandidates = readonly (string | null | undefined)[]

export type PaneAgentIdentityEvidence = {
  /** Agents of hook rows whose turn is still running. */
  liveHookAgents?: AgentCandidates
  /** Agents recognized from the pane's foreground process. */
  foregroundAgents?: AgentCandidates
  /** Agents the pane was launched to run. */
  launchAgents?: AgentCandidates
  /** Agents of hook rows whose turn already ended. */
  doneHookAgents?: AgentCandidates
}

// Why: ordered strongest first. The terminal title is deliberately not evidence — it carries
// task text, so a pane merely mentioning "claude" would be routed as one.
const EVIDENCE_ORDER = [
  'liveHookAgents',
  'foregroundAgents',
  'launchAgents',
  'doneHookAgents'
] as const satisfies readonly (keyof PaneAgentIdentityEvidence)[]

/** Resolves the agent running in a pane, or undefined when unknown or contested. */
export function resolvePublishedPaneAgentIdentity(
  evidence: PaneAgentIdentityEvidence
): TuiAgent | undefined {
  for (const source of EVIDENCE_ORDER) {
    const agents = new Set((evidence[source] ?? []).filter(isTuiAgent))
    if (agents.size === 0) {
      continue
    }
    // Why: two sources of equal strength that disagree leave no safe pick; guessing would
    // route a message to the wrong agent, so the identity stays unknown.
    return agents.size === 1 ? [...agents][0] : undefined
  }
  return undefined
}
