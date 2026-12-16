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
  test(`new-chat alerts have no violations in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('vueuse-color-scheme', value), theme)
    await signIn(page)
    await page.getByRole('link', { name: 'Team' }).click()
    await expect(page.locator('[data-part~="nav-badge"]')).toHaveText('2')
    await scan(page, 'team with the Inbox count')

    await page.getByRole('button', { name: 'New chat sound' }).click()
    await expect(page.getByRole('button', { name: 'New chat sound' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    await scan(page, 'sound switched off')

    await page.getByRole('button', { name: 'Toggle sidebar' }).click()
    await expect(page.getByRole('link', { name: 'Inbox, 2 new' })).toBeVisible()
    await scan(page, 'collapsed sidebar with the Inbox count')
    await page.getByRole('button', { name: 'Toggle sidebar' }).click()

    await page.getByRole('link', { name: /^Inbox/ }).click()
    const box = page.getByRole('textbox', { name: 'Reply to Vera Visitor' })
    await box.fill('Hello Vera')
    await box.press('Enter')
    const mine = page.locator('[data-author="agent"]').last()
    // The receipts follow on their own: delivered, then seen, then the customer types for about a second.
    await expect(mine.locator('[data-status="delivered"]')).toBeVisible()
    await expect(mine.locator('[data-status="read"]')).toBeVisible()
    const typing = page.getByRole('status').filter({ hasText: 'is typing' })
    await expect(typing).toHaveCount(1)
    await scan(page, 'customer typing')
    await expect(page.getByRole('log', { name: 'Messages' })).toContainText('That worked', {
      timeout: 15_000,
    })
    await expect(mine.locator('[data-status="read"]')).toBeVisible()
    await scan(page, 'seen tick')
  })
}
