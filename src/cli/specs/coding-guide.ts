import type { CommandSpec } from '../args'
import { GLOBAL_FLAGS } from '../args'

export const CODING_GUIDE_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['guide', 'start'],
    summary: 'Replay a coding-guide script in the Argus editor',
    usage:
      'argus guide start --file <guide.json> [--mode watch|type] [--worktree <selector>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'file', 'mode', 'worktree'],
    notes: [
      'The guide is validated locally before it is sent; schema errors are printed per JSON path so the script can be fixed.',
      'watch (default) types the code live; type shows it as ghost text the user types over.',
      'When --worktree is omitted, local CLI calls infer the current Argus worktree from cwd.'
    ],
    examples: [
      'argus guide start --file guide.json',
      'argus guide start --file guide.json --mode type --worktree active'
    ]
  }
]
