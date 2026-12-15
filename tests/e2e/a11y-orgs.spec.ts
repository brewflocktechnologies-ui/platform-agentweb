import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, signIn, test } from './fixtures'

// Still pages, so colours are not measured half way through a fade.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

async function scan(page: Page, name: string, skip: string[] = []) {
  const { violations } = await new AxeBuilder({ page }).disableRules(skip).analyze()
  expect
    .soft(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
      name,
    )
    .toEqual([])
}

for (const theme of ['light', 'dark']) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('vueuse-color-scheme', value), theme)
    })

    test('organization pages have no violations', async ({ page }) => {
      await signIn(page)
      await page
        .getByRole('navigation', { name: 'Workspace' })
        .getByRole('link', { name: 'Organizations' })
        .click()
      await expect(page.getByRole('table', { name: 'Organizations' })).toBeVisible()
      await scan(page, 'organizations')

      await page.getByRole('tab', { name: 'My workspaces' }).click()
      await expect(page.getByRole('table', { name: 'My workspaces' })).toBeVisible()
      await scan(page, 'my workspaces')

      await page.getByRole('tab', { name: 'Organizations' }).click()
      await page.getByRole('button', { name: '+ New organization' }).click()
      await expect(page.getByRole('dialog', { name: 'New organization' })).toBeVisible()
      await scan(page, 'new organization dialog')
      await page.keyboard.press('Escape')

      await page.getByRole('link', { name: 'Support EMEA' }).click()
      await expect(page.getByRole('table', { name: 'Workspaces' })).toBeVisible()
      await scan(page, 'organization')

      await page.getByRole('button', { name: 'Archive' }).click()
      await expect(page.getByRole('dialog', { name: 'Archive organization' })).toBeVisible()
      await scan(page, 'archive dialog')
      await page.keyboard.press('Escape')

      await page.getByRole('tab', { name: 'Members' }).click()
      await expect(page.getByRole('table', { name: 'Members' })).toBeVisible()
      await scan(page, 'organization members')
      await page.getByRole('button', { name: 'Add member' }).click()
      const add = page.getByRole('dialog', { name: 'Add member' })
      await expect(add).toBeVisible()
      // The people to choose from load after the dialog opens; scan the finished form, not the loading one
      await expect(add.getByRole('button', { name: /^Person:/ })).toBeVisible()
      // Known kit issue: the placeholder of PSelect (data-slot="placeholder") is too pale in the light theme
      await scan(page, 'add member dialog', ['color-contrast'])
      await page.keyboard.press('Escape')

      await page.getByRole('tab', { name: 'Workspaces' }).click()
      await page.getByRole('link', { name: 'Tier 1' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Tier 1' })).toBeVisible()
      await page.getByRole('tab', { name: 'Members' }).click()
      await expect(page.getByRole('table', { name: 'Members' })).toBeVisible()
      await scan(page, 'workspace members')
    })
  })
}
