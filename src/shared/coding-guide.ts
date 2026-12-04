import { z } from 'zod'

/**
 * Contract for a coding guide: a script an agent writes instead of editing files itself.
 * Argus replays it step by step — typing the code live ("watch") or showing it as ghost
 * text the user types over ("type").
 */
export const CODING_GUIDE_VERSION = 1
export const CODING_GUIDE_MAX_STEPS = 300
export const CODING_GUIDE_MAX_TEXT_LENGTH = 100_000
export const CODING_GUIDE_MAX_PROSE_LENGTH = 4_000

/** Workspace-relative, forward slashes, no traversal — the guide may only touch its own workspace. */
const RelativeFilePath = z
  .string()
  .min(1)
  .max(1_024)
  .refine(
    (path) =>
      !path.startsWith('/') &&
      !path.includes('\\') &&
      !/^[a-zA-Z]:/.test(path) &&
      path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..'),
    'file must be a workspace-relative path with forward slashes and no "." or ".." segments'
  )

const Code = z.string().max(CODING_GUIDE_MAX_TEXT_LENGTH)

/** `create` writes a new file; `edit` follows the Edit tool: oldText must match exactly once. */
export const CodingGuideEditSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('create'), text: Code }),
  z.object({ kind: z.literal('edit'), oldText: Code.min(1), newText: Code })
])

export const CodingGuideStepSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(200),
  /** Why this step exists — shown beside the editor while it plays. */
  explanation: z.string().max(CODING_GUIDE_MAX_PROSE_LENGTH),
  file: RelativeFilePath,
  edit: CodingGuideEditSchema,
  /** What the user can run or observe to confirm the step ("given X it returns Y"). */
  check: z.string().max(CODING_GUIDE_MAX_PROSE_LENGTH).optional()
})

export const CodingGuideModeSchema = z.enum(['watch', 'type'])

export const CodingGuideSchema = z
  .object({
    version: z.literal(CODING_GUIDE_VERSION),
    id: z.string().min(1).max(64),
    title: z.string().min(1).max(200),
    summary: z.string().max(CODING_GUIDE_MAX_PROSE_LENGTH),
    /** How the agent proved the code before scripting it; expected for watch guides. */
    verification: z
      .object({
        command: z.string().min(1).max(500),
        result: z.string().max(CODING_GUIDE_MAX_PROSE_LENGTH)
      })
      .optional(),
    steps: z.array(CodingGuideStepSchema).min(1).max(CODING_GUIDE_MAX_STEPS)
  })
  .refine(
    (guide) => new Set(guide.steps.map((step) => step.id)).size === guide.steps.length,
    'step ids must be unique'
  )

export type CodingGuideEdit = z.infer<typeof CodingGuideEditSchema>
export type CodingGuideStep = z.infer<typeof CodingGuideStepSchema>
export type CodingGuideMode = z.infer<typeof CodingGuideModeSchema>
export type CodingGuide = z.infer<typeof CodingGuideSchema>

/** What main pushes to the renderer when an agent starts a guide. */
export type CodingGuideStartPayload = {
  worktreeId: string
  /** Pane of the agent that sent the guide, when the CLI ran inside one — ties the guide to its session. */
  paneKey?: string
  mode: CodingGuideMode
  guide: CodingGuide
}
