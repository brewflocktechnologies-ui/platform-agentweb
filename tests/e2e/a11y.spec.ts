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

    test('sign-in screens have no violations', async ({ page }) => {
      await page.goto('/login')
      await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible()
      await scan(page, 'login')
      await page.getByRole('link', { name: 'Sign Up' }).click()
      await expect(page.getByRole('heading', { name: 'Join Brewflock' })).toBeVisible()
      await scan(page, 'signup')
      await page.goto('/nowhere')
      await expect(page).toHaveTitle(/Page not found/)
      // Known kit issue: PErrorPage puts its "Back" button outside its own <main>.
      await scan(page, 'not found', ['region'])
    })

    test('workspace pages have no violations', async ({ page }) => {
      await signIn(page)
      await expect(page.getByRole('heading', { name: 'Research Agent' })).toBeVisible()
      await scan(page, 'agents')

      await page.getByRole('button', { name: '+ Create Agent' }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await scan(page, 'create agent dialog')
      await page.keyboard.press('Escape')

      await page.getByRole('button', { name: /^Notifications/ }).click()
      await expect(page.getByText('Mark all read')).toBeVisible()
      await scan(page, 'notifications')
      await page.keyboard.press('Escape')

      await page.getByRole('button', { name: /account menu/i }).click()
      await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
      await scan(page, 'account menu')
      await page.keyboard.press('Escape')

      await page.getByRole('link', { name: 'Human Agents' }).click()
      await expect(page.getByRole('table', { name: 'Human agents' })).toBeVisible()
      await scan(page, 'people')

      await page.getByRole('link', { name: 'Inbox' }).click()
      await expect(page.locator('[data-part="message"]')).toHaveCount(3)
      await scan(page, 'inbox')

      await page.getByRole('link', { name: 'Tenants' }).click()
      await expect(page.getByRole('table')).toBeVisible()
      await scan(page, 'tenants')
      await page.getByRole('button', { name: '+ New tenant' }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await scan(page, 'new tenant dialog')
      await page.keyboard.press('Escape')
      await page.getByRole('link', { name: 'Acme Support' }).click()
      await expect(page.getByRole('table', { name: 'Members' })).toBeVisible()
      await scan(page, 'tenant detail')
    })
  })
}
