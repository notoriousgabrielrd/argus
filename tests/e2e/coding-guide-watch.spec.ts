/**
 * E2E for the coding guide's watch mode: a guide pushed from main is typed into the
 * editor step by step and each step lands on disk.
 */

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from './helpers/orca-app'
import { openCodingGuide } from './helpers/coding-guide'
import { waitForActiveWorktree, waitForSessionReady } from './helpers/store'

const FILE = 'guide-demo/sum.ts'
const CREATED = 'export function sum(a: number, b: number): number {\n  return a + b\n}\n'
const EDITED =
  'export function sum(a: number, b: number): number {\n  const total = a + b\n  return total\n}\n'

test('types a guide into the editor one step at a time and saves each step', async ({
  orcaPage,
  electronApp
}) => {
  await waitForSessionReady(orcaPage)
  const worktreeId = await waitForActiveWorktree(orcaPage)
  const worktreePath = await orcaPage.evaluate(
    (id) => window.__store?.getState().getKnownWorktreeById(id)?.path ?? null,
    worktreeId
  )
  expect(worktreePath).not.toBeNull()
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
        id: 'e2e-sum',
        title: 'Add a sum function',
        summary: '',
        steps: [
          {
            id: 'create',
            title: 'Create the module',
            explanation: 'A new file holds the function.',
            file: FILE,
            edit: { kind: 'create', text: CREATED }
          },
          {
            id: 'name-total',
            title: 'Name the result',
            explanation: 'A named total reads better.',
            file: FILE,
            edit: {
              kind: 'edit',
              oldText: '  return a + b\n',
              newText: '  const total = a + b\n  return total\n'
            }
          }
        ]
      }
    }
  )

  const panel = orcaPage.locator('[data-coding-guide-phase]')
  // The guide arrives quietly: nothing takes the screen until the user opens it.
  await expect(orcaPage.locator('[data-coding-guide-bubble]')).toBeVisible()
  await expect(panel).toHaveCount(0)
  await openCodingGuide(orcaPage, 'Add a sum function')
  // Nothing is written until the user accepts the guide on its start screen.
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'intro')
  await expect(panel).toContainText('Add a sum function')
  await expect(panel).toContainText('2 steps in 1 files')
  await expect(panel).toContainText('The agent has not run this code yet')
  await expect(panel.getByRole('radio', { name: 'Watch' })).toBeChecked()
  expect(existsSync(filePath)).toBe(false)

  await panel.getByRole('button', { name: 'Start' }).click()
  await expect(panel).toContainText('Create the module')
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'between-steps', {
    timeout: 30_000
  })
  await expect.poll(() => readFileSync(filePath, 'utf8')).toBe(CREATED)

  await panel.getByRole('button', { name: 'Next step' }).click()
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'finished', { timeout: 30_000 })
  await expect.poll(() => readFileSync(filePath, 'utf8')).toBe(EDITED)

  // Back undoes the last step on disk and stops on it; playing it again rewrites it.
  await panel.getByRole('button', { name: 'Back' }).click()
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'ready', { timeout: 30_000 })
  await expect(panel).toContainText('Step 2 of 2')
  await expect.poll(() => readFileSync(filePath, 'utf8')).toBe(CREATED)
  await panel.getByRole('button', { name: 'Play step' }).click()
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'finished', { timeout: 30_000 })
  await expect.poll(() => readFileSync(filePath, 'utf8')).toBe(EDITED)

  // Backing out of the step that created the file removes the file.
  await panel.getByRole('button', { name: 'Back' }).click()
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'ready', { timeout: 30_000 })
  await panel.getByRole('button', { name: 'Back' }).click()
  await expect(panel).toContainText('Step 1 of 2')
  await expect.poll(() => existsSync(filePath)).toBe(false)
  await expect(panel.getByRole('button', { name: 'Back' })).toBeDisabled()
})

test('the guide panel drags by its header and minimizes to a draggable bubble', async ({
  orcaPage,
  electronApp
}) => {
  await waitForSessionReady(orcaPage)
  const worktreeId = await waitForActiveWorktree(orcaPage)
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
        id: 'e2e-drag',
        title: 'Drag me',
        summary: '',
        steps: [
          {
            id: 'only',
            title: 'Only step',
            explanation: '',
            file: 'guide-demo/drag.ts',
            edit: { kind: 'create', text: 'export {}\n' }
          }
        ]
      }
    }
  )

  const panel = orcaPage.locator('[data-coding-guide-phase]')
  await openCodingGuide(orcaPage, 'Drag me')
  const before = await panel.boundingBox()
  const handle = await panel.locator('[data-coding-guide-drag-handle]').boundingBox()
  expect(before && handle).toBeTruthy()
  await orcaPage.mouse.move(handle!.x + 20, handle!.y + 10)
  await orcaPage.mouse.down()
  await orcaPage.mouse.move(handle!.x - 180, handle!.y - 140, { steps: 8 })
  await orcaPage.mouse.up()
  const after = await panel.boundingBox()
  expect(Math.round(before!.x - after!.x)).toBe(200)
  expect(Math.round(before!.y - after!.y)).toBe(150)

  await panel.getByRole('button', { name: 'Minimize' }).click()
  const bubble = orcaPage.locator('[data-coding-guide-bubble]')
  await expect(bubble).toContainText('0/1')
  await expect(panel).toHaveCount(0)

  // A drag moves the bubble without reopening the panel; a plain click reopens it where it was left.
  const bubbleBefore = await bubble.boundingBox()
  await orcaPage.mouse.move(bubbleBefore!.x + 10, bubbleBefore!.y + 10)
  await orcaPage.mouse.down()
  await orcaPage.mouse.move(bubbleBefore!.x - 290, bubbleBefore!.y - 90, { steps: 8 })
  await orcaPage.mouse.up()
  const bubbleAfter = await bubble.boundingBox()
  expect(Math.round(bubbleBefore!.x - bubbleAfter!.x)).toBe(300)
  await expect(panel).toHaveCount(0)

  await bubble.click()
  await expect(panel).toBeVisible()
  expect(Math.round((await panel.boundingBox())!.x)).toBe(Math.round(after!.x))
})

test('the mode switch in the panel applies from the next step', async ({
  orcaPage,
  electronApp
}) => {
  await waitForSessionReady(orcaPage)
  const worktreeId = await waitForActiveWorktree(orcaPage)
  const worktreePath = await orcaPage.evaluate(
    (id) => window.__store?.getState().getKnownWorktreeById(id)?.path ?? null,
    worktreeId
  )
  const switched = 'guide-demo/switched.ts'
  const filePath = join(worktreePath as string, ...switched.split('/'))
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
        id: 'e2e-switch',
        title: 'Switch modes',
        summary: '',
        steps: [
          {
            id: 'create',
            title: 'Create the module',
            explanation: '',
            file: switched,
            edit: { kind: 'create', text: CREATED }
          },
          {
            id: 'name-total',
            title: 'Name the result',
            explanation: '',
            file: switched,
            edit: {
              kind: 'edit',
              oldText: '  return a + b\n',
              newText: '  const total = a + b\n  return total\n'
            }
          }
        ]
      }
    }
  )

  const panel = orcaPage.locator('[data-coding-guide-phase]')
  await openCodingGuide(orcaPage, 'Switch modes')
  await panel.getByRole('button', { name: 'Start' }).click()
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'between-steps', {
    timeout: 30_000
  })
  await expect.poll(() => readFileSync(filePath, 'utf8')).toBe(CREATED)

  // Watched the first step; the second is typed by hand.
  await panel.getByRole('radio', { name: 'Type' }).click()
  await expect(panel).toContainText('Coding guide · Type')
  await panel.getByRole('button', { name: 'Next step' }).click()
  await expect(panel).toContainText('crossed-out')
  await expect(panel.getByRole('radio', { name: 'Watch' })).toBeDisabled()
  expect(readFileSync(filePath, 'utf8')).toBe(CREATED)
  await panel.getByRole('button', { name: 'Use suggestion' }).click()
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'finished', { timeout: 30_000 })
  await expect.poll(() => readFileSync(filePath, 'utf8')).toBe(EDITED)
})

test('"Not now" keeps the guide: it comes back from the bubble, and only Discard forgets it', async ({
  orcaPage,
  electronApp
}) => {
  await waitForSessionReady(orcaPage)
  const worktreeId = await waitForActiveWorktree(orcaPage)
  const worktreePath = await orcaPage.evaluate(
    (id) => window.__store?.getState().getKnownWorktreeById(id)?.path ?? null,
    worktreeId
  )
  const guide = (id: string, title: string, file: string): unknown => ({
    worktreeId,
    mode: 'watch',
    guide: {
      version: 1,
      id,
      title,
      summary: `Summary of ${title}.`,
      verification: { command: 'pnpm test', result: '3 passed' },
      steps: [
        {
          id: 'only',
          title: 'Only step',
          explanation: '',
          file,
          edit: { kind: 'create', text: 'export {}\n' }
        }
      ]
    }
  })
  const send = (payload: unknown): Promise<void> =>
    electronApp.evaluate(({ BrowserWindow }, sent) => {
      for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send('ui:codingGuideStart', sent)
      }
    }, payload)

  const panel = orcaPage.locator('[data-coding-guide-phase]')
  const bubble = orcaPage.locator('[data-coding-guide-bubble]')
  const chooser = orcaPage.locator('[data-coding-guide-chooser]')

  // Two guides arrive and wait; the user opens the second.
  await send(guide('e2e-keep-a', 'First kept guide', 'guide-demo/kept-a.ts'))
  await send(guide('e2e-keep-b', 'Second kept guide', 'guide-demo/kept-b.ts'))
  await openCodingGuide(orcaPage, 'Second kept guide')
  await expect(panel).toContainText('Summary of Second kept guide.')
  await expect(panel).toContainText('pnpm test')

  await panel.getByRole('button', { name: 'Not now' }).click()
  await expect(panel).toHaveCount(0)
  expect(existsSync(join(worktreePath as string, 'guide-demo', 'kept-b.ts'))).toBe(false)

  // Dismissed, not lost: the bubble leads back to both.
  await bubble.click()
  await expect(chooser).toContainText('First kept guide')
  await chooser.getByRole('button', { name: /^Second kept guide/ }).click()
  await expect(panel).toContainText('Summary of Second kept guide.')
  await expect(panel).toHaveAttribute('data-coding-guide-phase', 'intro')

  await panel.getByRole('button', { name: 'Close guide' }).click()
  await bubble.click()
  await chooser.getByRole('button', { name: 'Discard Second kept guide' }).click()
  await expect(chooser).not.toContainText('Second kept guide')
  await expect(chooser).toContainText('First kept guide')
})
