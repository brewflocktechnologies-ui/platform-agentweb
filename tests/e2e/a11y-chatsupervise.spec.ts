import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, signIn, test } from './fixtures'

// Still pages, so colours are not measured half way through a fade.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

async function scan(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect
    .soft(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
      name,
    )
    .toEqual([])
}

for (const theme of ['light', 'dark']) {
  test(`supervise chat and Human Agents have no violations in the ${theme} theme`, async ({
    page,
  }) => {
    await page.addInitScript((value) => localStorage.setItem('vueuse-color-scheme', value), theme)
    await signIn(page)
    await page.goto('/chat/supervise')
    await expect(page.getByRole('table', { name: 'Conversations' })).toBeVisible()
    await scan(page, 'conversations')

    await page.getByRole('tab', { name: 'Agents' }).click()
    await expect(page.getByRole('table', { name: 'Agents and their load' })).toBeVisible()
    await scan(page, 'agents')

    await page.getByRole('tab', { name: 'Conversations' }).click()
    await page.getByRole('button', { name: 'Open Cannot sign in from Vera Visitor' }).click()
    await expect(page.getByText('Hi, I cannot sign in to my account.')).toBeVisible()
    await scan(page, 'thread')

    await page.getByRole('button', { name: 'Move to inbox' }).click()
    await expect(page.getByRole('dialog', { name: 'Move to another inbox' })).toBeVisible()
    await scan(page, 'move dialog')
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Close conversation' }).click()
    await expect(page.getByRole('dialog', { name: 'Close conversation' })).toBeVisible()
    await scan(page, 'close dialog')
    await page.keyboard.press('Escape')

    await page.goto('/people')
    await expect(page.getByRole('table', { name: 'Human agents' })).toBeVisible()
    await scan(page, 'people')
  })
}
