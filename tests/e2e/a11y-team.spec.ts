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
  test(`team page has no violations in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('vueuse-color-scheme', value), theme)
    await signIn(page)
    await page
      .getByRole('navigation', { name: 'Workspace' })
      .getByRole('link', { name: 'Team' })
      .click()
    await expect(page.getByRole('table', { name: 'Team' })).toBeVisible()
    await scan(page, 'team')

    await page.getByRole('button', { name: 'Add member' }).click()
    const add = page.getByRole('dialog', { name: 'Add member' })
    await add.getByLabel('E-mail address').fill('omar@example.test')
    await add.getByRole('button', { name: 'Find' }).click()
    await expect(add.getByRole('status')).toContainText('Omar Aziz')
    await scan(page, 'add member dialog')
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Change role of Sam Support' }).click()
    await expect(page.getByRole('dialog', { name: 'Change role' })).toBeVisible()
    await scan(page, 'change role dialog')
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Remove Sam Support' }).click()
    await expect(page.getByRole('dialog', { name: 'Remove member' })).toBeVisible()
    await scan(page, 'remove member dialog')
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Rename' }).click()
    await expect(page.getByRole('dialog', { name: 'Rename tenant' })).toBeVisible()
    await scan(page, 'rename dialog')
  })
}
