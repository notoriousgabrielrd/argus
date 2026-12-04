/**
 * E2E for the coding guide's type mode: the user types freely in the editor while the step's
 * suggested code stays visible as ghost text, and the step ends when the user says so.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from './helpers/orca-app'
import { openCodingGuide } from './helpers/coding-guide'
import { waitForActiveWorktree, waitForSessionReady } from './helpers/store'

const FILE = 'guide-demo/typed.ts'
const CREATED = 'export function sum(a: number, b: number): number {\n  return a + b\n}\n'

test('the user types freely beside the ghost suggestion and decides when a step is done', async ({
  orcaPage,
  electronApp
}) => {
  await waitForSessionReady(orcaPage)
  const worktreeId = await waitForActiveWorktree(orcaPage)
  const worktreePath = await orcaPage.evaluate(
    (id) => window.__store?.getState().getKnownWorktreeById(id)?.path ?? null,
    worktreeId
  )
  const filePath = join(worktreePath as string, ...FILE.split('/'))

  await electronApp.evaluate(
    ({ BrowserWindow }, payload) => {
      for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send('ui:codingGuideStart', payload)
      }
    },
    {
      worktreeId,
      mode: 'watch',
      guide: {
        version: 1,
        id: 'e2e-type',
        title: 'Type a sum function',
        summary: '',
        steps: [
          {
            id: 'create',
            title: 'Create the module',
            explanation: '',
            file: FILE,
            edit: { kind: 'create', text: CREATED }
          },
          {
            id: 'add-note',
            title: 'Explain the sum',
            explanation: '',
            file: FILE,
            edit: {
              kind: 'edit',
              oldText: '  return a + b\n',
              newText: '  // adds both\n  return a + b\n'
            }
          },
          {
            id: 'name-total',
            title: 'Name the result',
            explanation: '',
            file: FILE,
            edit: {
              kind: 'edit',
              oldText: '  return a + b\n',
              newText: '  const total = a + b\n  return total\n'
            }
          },
          {
            id: 'lost-anchor',
            title: 'Rename the function',
            explanation: '',
            file: FILE,
            edit: { kind: 'edit', oldText: 'function add(', newText: 'function plus(' }
          }
        ]
      }
    }
  )

  const panel = orcaPage.locator('[data-coding-guide-phase]')
  const ghostLine = orcaPage.locator('.coding-guide-ghost-text')
  const ghostBlock = orcaPage.locator('.coding-guide-ghost-zone')
  await openCodingGuide(orcaPage, 'Type a sum function')
  // The agent suggested watching; the user picks typing on the start screen instead.
  await panel.getByRole('radio', { name: 'Type' }).click()
  await panel.getByRole('button', { name: 'Start' }).click()

  // The whole suggestion is visible before a key is pressed; none of it is in the file.
  await expect(ghostLine.first()).toContainText('export function sum')
  await expect(ghostBlock).toContainText('return a + b')
  expect(readFileSync(filePath, 'utf8')).not.toContain('export')

  // Tab writes the suggested rest of the line; the lines not written yet stay as ghost text.
  await orcaPage.keyboard.type('export')
  await expect(ghostLine.first()).toContainText('function sum')
  await orcaPage.keyboard.press('Tab')
  await expect(ghostLine).toHaveCount(0)
  await expect(ghostBlock).toContainText('return a + b')

  // "Use suggestion" writes the guide's version of the step.
  await panel.getByRole('button', { name: 'Use suggestion' }).click()
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'between-steps', {
    timeout: 30_000
  })
  await expect.poll(() => readFileSync(filePath, 'utf8')).toBe(CREATED)
  await expect(ghostBlock).toHaveCount(0)

  // New lines in the middle of a file get a real, indented line to be typed on.
  await panel.getByRole('button', { name: 'Next step' }).click()
  await expect(ghostLine.first()).toContainText('// adds both')
  await orcaPage.keyboard.type('// mine')
  await panel.getByRole('button', { name: 'Step done' }).click()
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'between-steps', {
    timeout: 30_000
  })
  const NOTED = CREATED.replace('  return', '  // mine\n  return')
  await expect.poll(() => readFileSync(filePath, 'utf8')).toBe(NOTED)

  // "Use suggestion" writes the whole suggestion over the code the step replaces, even half-typed.
  await panel.getByRole('button', { name: 'Next step' }).click()
  await expect(panel).toContainText('crossed-out')
  await expect(ghostBlock).toContainText('const total = a + b')
  await orcaPage.keyboard.type('const t')
  await panel.getByRole('button', { name: 'Use suggestion' }).click()
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'between-steps', {
    timeout: 30_000
  })
  await expect
    .poll(() => readFileSync(filePath, 'utf8'))
    .toBe(NOTED.replace('  return a + b', '  const total = a + b\n  return total'))

  // A step whose place is gone becomes a manual step instead of a failure.
  await panel.getByRole('button', { name: 'Next step' }).click()
  await expect(panel).toContainText('no longer matches the guide')
  await expect(panel).toContainText('function plus(')
  await panel.getByRole('button', { name: 'Step done' }).click()
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'finished', { timeout: 30_000 })
})
