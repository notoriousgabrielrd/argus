import type { Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'

/**
 * Bring a received coding guide on screen the way a user does. A guide arrives quietly, so it
 * is reached through the bubble — directly when it is the only one kept, through the list when
 * there are several — after putting away whatever guide an earlier test left open.
 */
export async function openCodingGuide(page: Page, title: string): Promise<void> {
  const panel = page.locator('[data-coding-guide-phase]')
  const bubble = page.locator('[data-coding-guide-bubble]')
  const chooser = page.locator('[data-coding-guide-chooser]')
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await expect(panel.or(bubble).or(chooser).first()).toBeVisible()
    if (await panel.isVisible()) {
      if ((await panel.textContent())?.includes(title)) {
        return
      }
      await panel.getByRole('button', { name: 'Close guide' }).click()
    } else if (await chooser.isVisible()) {
      await chooser.getByRole('button', { name: title, exact: false }).first().click()
    } else {
      await bubble.click()
    }
  }
  await expect(panel).toContainText(title)
}
