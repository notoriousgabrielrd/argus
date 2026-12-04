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

A **coding guide** is a JSON script of small file edits that you write instead of editing the
files yourself. Argus replays it in the editor, step by step, with your explanation beside it.

Below, `ORCA` is the CLI you resolved (see the `argus-cli` guide): `$ORCA_CLI_COMMAND` if set,
else `argus-dev` in a dev checkout, else `argus`.

## When to use it

- The user asks to **watch** you code, or to see the change written live: mode `watch`.
- The user wants to **type it themselves**, guided, to learn or to own the code: mode `type`.
- Otherwise just edit files normally. Do not start a guide the user did not ask for.

## The script

One JSON file. Start it with `ORCA guide start --file <guide.json> [--mode watch|type] [--worktree <selector>]`.
`--mode` defaults to `watch`; `--worktree` defaults to the current worktree.

```json
{
  "version": 1,
  "id": "add-greeting",
  "title": "Add a greeting helper",
  "summary": "One paragraph: what gets built and why.",
  "verification": { "command": "pnpm vitest run src/greet.test.ts", "result": "1 passed" },
  "steps": [
    {
      "id": "create-greet",
      "title": "Create the helper",
      "explanation": "Why this step exists.",
      "file": "src/greet.ts",
      "edit": { "kind": "create", "text": "export function greet(name: string) {\n  return `Hi ${name}`\n}\n" },
      "check": "greet('Ana') returns 'Hi Ana'."
    },
    {
      "id": "polite-greeting",
      "title": "Make it polite",
      "explanation": "Users expect punctuation.",
      "file": "src/greet.ts",
      "edit": { "kind": "edit", "oldText": "`Hi ${name}`", "newText": "`Hi ${name}!`" }
    }
  ]
}
```

- `file` is workspace-relative, forward slashes, no `.` or `..` segments.
- `edit.kind` is `create` (writes a new file with `text`) or `edit`.
- `edit` follows the Edit tool: `oldText` must match **exactly once** in the file *as it is at
  that step*, after all earlier steps ran. Include enough surrounding text to be unique, and
  check each `oldText` against the previous steps' output, not the final file.
- Step `id`s are unique. At most 300 steps.
- `verification` records how you proved the code works before scripting it. Fill it for `watch`.

`ORCA guide start` validates the file before sending it and prints each schema error by JSON
path (for example `steps.2.file`). Fix the script and rerun; do not work around the error.

## Writing good steps

- **Small:** one idea per step. If the explanation needs "and", split the step.
- **`explanation`** says *why*, not what — the code already shows what.
- **`check`** says how the user confirms the step: "given X it returns Y", or a command to run.

## Mode `watch`: implement and test first

The script starts from the working tree as it is *before* the change, so the order matters:

1. Implement the change and test it for real.
2. Keep the result: the test command and its output go into `verification`.
3. **Undo your changes in the working tree** so it matches the state the first step expects.
   Do this carefully and only for the files you touched; never discard the user's own work.
4. Write the script, then run `ORCA guide start --file <guide.json> --mode watch`.

## Mode `type`: do not implement

Do not write the code to disk. Write the script and run
`ORCA guide start --file <guide.json> --mode type`. The user types the code themselves.

Typing is free: the step's code is shown as a grey suggestion, and the user may write something
different and mark the step done. So in `type` guides:

- Keep each `oldText` anchor as small and as stable as you can (a signature line, not a whole
  body). An anchor the user rewrote can no longer be found; Argus then shows that step as a
  manual change instead of placing the suggestion.
- Make steps independent where possible, so one step written differently does not strand the next.
- Always fill `check`: with free typing it is how the user knows their version still does the job.

## The user makes the final choice

Starting a guide only delivers it: it waits in Argus (a bubble in the app, a row in the notch)
until the user opens it, so tell the user it is ready. On its start screen they see the title, `summary`, how
many steps and files it has, and `verification` (or a note that the code was never run), then
picks Watch or Type and presses Start — or dismisses it. `--mode` is only the preselection.

So write every guide to survive both choices: fill `summary` with what the change does and why,
fill `check` on each step, and never claim in `verification` a test you did not run.

## After it starts

Do not edit the script's files yourself once the guide is running: Argus owns them until it
finishes, and your edits would make later `oldText` matches fail. If the script is wrong,
tell the user, then fix the script and start a new guide.
