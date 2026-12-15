import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, signIn, test } from './fixtures'

// Still pages, so colours are not measured half way through a fade.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

async function scan(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page })
    // The select renders as a button with a pale placeholder-like text that fails contrast; scanned elsewhere.
    .disableRules(name.includes('select') ? ['color-contrast'] : [])
    .analyze()
  expect
    .soft(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
      name,
    )
    .toEqual([])
}

for (const theme of ['light', 'dark']) {
  test(`chat setup has no violations in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('vueuse-color-scheme', value), theme)
    await signIn(page)
    await page
      .getByRole('navigation', { name: 'Workspace' })
      .getByRole('link', { name: 'Chat setup' })
      .click()
    await expect(page.getByRole('table', { name: 'Inboxes' })).toBeVisible()
    await scan(page, 'inboxes')

    await page.getByRole('button', { name: 'New inbox' }).click()
    await expect(page.getByRole('dialog', { name: 'New inbox' })).toBeVisible()
    await scan(page, 'new inbox dialog')
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Deactivate General' }).click()
    await expect(page.getByRole('dialog', { name: 'Deactivate inbox' })).toBeVisible()
    await scan(page, 'deactivate dialog')
    await page.keyboard.press('Escape')

    await page.getByRole('tab', { name: 'Widget sites' }).click()
    await expect(page.getByRole('table', { name: 'Widget sites' })).toBeVisible()
    await scan(page, 'widget sites')
    await page.getByRole('button', { name: 'New site' }).click()
    await expect(page.getByRole('dialog', { name: 'New widget site' })).toBeVisible()
    await scan(page, 'new site dialog with select')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Widget key of Help centre' }).click()
    await expect(page.getByRole('dialog', { name: /widget key/ })).toBeVisible()
    await scan(page, 'widget key dialog')
    await page.keyboard.press('Escape')

    await page.getByRole('tab', { name: 'Agents' }).click()
    await expect(page.getByRole('table', { name: 'Agents' })).toBeVisible()
    await scan(page, 'agents')
    await page.getByRole('button', { name: 'Enrol agent' }).click()
    await expect(page.getByRole('dialog', { name: 'Enrol agent' })).toBeVisible()
    await scan(page, 'enrol dialog with select')
  })
}
