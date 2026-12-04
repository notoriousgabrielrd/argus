---
name: coding-guide
description: >-
  Replay code in the Argus editor as a step-by-step coding guide instead of editing files
  yourself. Use when the user asks to "watch" the AI code, wants to "type it myself" with
  guidance, asks for a walkthrough or tutorial of an implementation, or wants to learn from
  a change as it is written. The agent writes a JSON script of small edits; Argus plays it
  (`watch`) or shows it as ghost text the user types over (`type`). Use `argus-cli` for the
  raw file, terminal, and worktree commands.
---

# Coding guide

This file is a discovery stub, not the usage guide. The full, version-matched coding-guide
reference is served by the `argus` binary itself — kept out of this file on purpose so it can
never drift from the binary that will actually run your commands.

A **coding guide** is a JSON script of small file edits that you write *instead of editing the
files yourself*. Argus replays it in the editor: `watch` types the code live while the user
follows along, `type` shows it as ghost text that the user types over.

Engage this guide when the user asks to watch you code, wants to type the code themselves with
guidance, or asks for a walkthrough of an implementation. Use the `argus-cli` guide for raw
file, terminal, and worktree commands.

## Resolve the CLI for this session

- `$ORCA_CLI_COMMAND` if set (Argus exports it for managed WSL sessions),
- else `argus-dev` in a dev checkout that exposes `ORCA_DEV_REPO_ROOT`,
- else `argus`.

A bare `orca` on PATH is not this CLI: that is the GNOME Orca screen reader, and running it
starts speech on the user's machine.

## Load the full guide before writing a script

```text
ORCA skills get coding-guide
```

That prints the complete, version-matched reference for the exact binary that will handle your
next commands — the script format, how to size and explain steps, and the exact order of
implement, test, undo, and start for each mode.

Don't guess the script schema from memory or from a cached copy of this stub.

## If an older Argus does not recognize `skills get`

Run `ORCA guide start --help`. If that command is missing too, this Argus predates coding
guides: tell the user, and do not fall back to editing the files unprompted.
