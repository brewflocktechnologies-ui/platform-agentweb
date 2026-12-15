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
  test(`inbox work has no violations in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('vueuse-color-scheme', value), theme)
    await signIn(page)
    await page.getByRole('link', { name: 'Inbox' }).click()
    await expect(page.getByRole('heading', { name: 'Vera Visitor' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Chat offer from Omar Customer' })).toBeVisible()
    await scan(page, 'inbox with an offer and a thread')

    await page.getByRole('button', { name: /^Your status: \w+$/ }).click()
    await expect(page.getByRole('menuitemcheckbox', { name: /Away/ })).toBeVisible()
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Transfer' }).click()
    await expect(page.getByRole('dialog', { name: 'Transfer chat' })).toBeVisible()
    await scan(page, 'transfer dialog')
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Close chat' }).click()
    await expect(page.getByRole('dialog', { name: 'Close chat' })).toBeVisible()
    await scan(page, 'close dialog')
    await page.keyboard.press('Escape')

    await page.getByRole('link', { name: /Tess Prospect/ }).click()
    await expect(page.getByRole('button', { name: 'Claim this conversation' })).toBeVisible()
    await scan(page, 'waiting conversation')
  })
}
