import { expect, test as base, type Page } from '@playwright/test'

/** Every test also fails if the browser logged an error or a warning. */
export const test = base.extend<{ consoleGuard: void }>({
  consoleGuard: [
    async ({ page }, use) => {
      const problems: string[] = []
      page.on('console', (message) => {
        if (['error', 'warning'].includes(message.type())) problems.push(message.text())
      })
      page.on('pageerror', (error) => problems.push(error.message))
      await use()
      expect(problems).toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

export async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByRole('textbox', { name: 'Email or username' }).fill('alex@brewflock.ai')
  await page.getByLabel('Password').fill('not-a-real-password')
  await page.getByRole('button', { name: 'Log In →' }).click()
  await expect(page).toHaveURL('/agents')
  // The menu grows when the person's tenants arrive; clicking before that lands on whatever moved into place
  await expect(page.getByRole('button', { name: /^Tenant:/ })).toBeVisible()
}
