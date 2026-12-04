import { readFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import type { z } from 'zod'
import { CodingGuideModeSchema, CodingGuideSchema } from '../../shared/coding-guide'
import type { CommandHandler } from '../dispatch'
import { getOptionalStringFlag, getRequiredStringFlag } from '../flags'
import { printResult } from '../format'
import { RuntimeClientError } from '../runtime-client'
import { getOptionalWorktreeSelector, resolveCurrentWorktreeSelector } from '../selectors'

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map(
      (issue) => `  ${issue.path.length > 0 ? issue.path.join('.') : '(root)'}: ${issue.message}`
    )
    .join('\n')
}

async function loadGuide(file: string, cwd: string): Promise<z.infer<typeof CodingGuideSchema>> {
  let raw: string
  try {
    raw = await readFile(isAbsolute(file) ? file : join(cwd, file), 'utf8')
  } catch (error) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Cannot read guide file ${file}: ${error instanceof Error ? error.message : String(error)}`
    )
  }
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch (error) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Guide file ${file} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`
    )
  }
  const parsed = CodingGuideSchema.safeParse(json)
  if (!parsed.success) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Guide file ${file} failed validation:\n${formatIssues(parsed.error)}`
    )
  }
  return parsed.data
}

export const CODING_GUIDE_HANDLERS: Record<string, CommandHandler> = {
  'guide start': async ({ flags, cwd, client, json }) => {
    const mode = CodingGuideModeSchema.safeParse(getOptionalStringFlag(flags, 'mode') ?? 'watch')
    if (!mode.success) {
      throw new RuntimeClientError('invalid_argument', 'Invalid --mode. Use watch or type.')
    }
    const guide = await loadGuide(getRequiredStringFlag(flags, 'file'), cwd)
    const explicit = await getOptionalWorktreeSelector(flags, 'worktree', cwd, client)
    if (!explicit && client.isRemote) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Remote guide commands require --worktree because the client cwd cannot identify a server worktree.'
      )
    }
    const worktree = explicit ?? (await resolveCurrentWorktreeSelector(cwd, client))
    // Why: ties the guide to the agent session that sent it when the CLI runs inside a pane.
    const paneKey = process.env.ORCA_PANE_KEY
    const result = await client.call<{ guideId: string; steps: number }>('guide.start', {
      worktree,
      mode: mode.data,
      guide,
      ...(paneKey && paneKey.length <= 256 ? { paneKey } : {})
    })
    printResult(
      result,
      json,
      (value) => `Started ${mode.data} guide ${value.guideId} (${value.steps} steps).`
    )
  }
}
