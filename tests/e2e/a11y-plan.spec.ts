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
  test(`plan screens have no violations in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('vueuse-color-scheme', value), theme)
    await signIn(page)
    await page
      .getByRole('navigation', { name: 'Workspace' })
      .getByRole('link', { name: /^Plan/ })
      .click()
    await expect(page.getByRole('table', { name: 'Capabilities' })).toBeVisible()
    await scan(page, 'plan')

    await page.getByRole('button', { name: /^New support mode/ }).click()
    await page.getByRole('option', { name: 'Human only' }).click()
    await page.getByRole('button', { name: 'Change mode' }).click()
    await expect(page.getByRole('dialog', { name: 'Change support mode' })).toBeVisible()
    await scan(page, 'support mode dialog')
    await page.keyboard.press('Escape')

    await page
      .getByRole('navigation', { name: 'Workspace' })
      .getByRole('link', { name: 'Tenants' })
      .click()
    await page.getByRole('link', { name: 'Acme Support' }).click()
    await page.getByRole('tab', { name: 'Plan' }).click()
    await expect(page.getByRole('button', { name: 'Change plan' })).toBeVisible()
    await scan(page, 'tenant plan tab')
    await page.getByRole('button', { name: 'Change plan' }).click()
    await expect(page.getByRole('dialog', { name: 'Change plan' })).toBeVisible()
    await scan(page, 'change plan dialog')
  })
}
