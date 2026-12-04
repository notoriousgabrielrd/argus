import { z } from 'zod'
import { defineMethod, type RpcAnyMethod } from '../core'
import { CodingGuideModeSchema, CodingGuideSchema } from '../../../../shared/coding-guide'

const GuideStart = z.object({
  worktree: z
    .unknown()
    .transform((v) => (typeof v === 'string' ? v : ''))
    .pipe(z.string().min(1, 'Missing worktree selector')),
  mode: CodingGuideModeSchema,
  guide: CodingGuideSchema,
  paneKey: z.string().min(1).max(256).optional()
})

export const CODING_GUIDE_METHODS: RpcAnyMethod[] = [
  defineMethod({
    name: 'guide.start',
    params: GuideStart,
    handler: async (params, { runtime }) =>
      runtime.startCodingGuide(params.worktree, params.mode, params.guide, params.paneKey)
  })
]
