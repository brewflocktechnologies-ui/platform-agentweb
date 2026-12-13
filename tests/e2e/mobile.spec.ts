import type { Page } from '@playwright/test'
import { expect, signIn, test } from './fixtures'

const fitsWidth = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() => {
        const area = document.querySelector('.screen-page') ?? document.documentElement
        return area.scrollWidth - area.clientWidth
      }),
    )
    .toBeLessThanOrEqual(0)

async function go(page: Page, name: string) {
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
}

test.beforeEach(async ({ page }) => signIn(page))

test('navigates from the menu drawer, and nothing is cut off', async ({ page }) => {
  await fitsWidth(page)
  await go(page, 'Human Agents')
  await expect(page.getByRole('heading', { level: 1, name: 'Human Agents' })).toBeVisible()
  await fitsWidth(page)
  await go(page, 'Inbox')
  await expect(page).toHaveURL('/inbox')
  await fitsWidth(page)
})

test('shows the conversation list or one conversation', async ({ page }) => {
  await go(page, 'Inbox')
  await page.getByRole('link', { name: /David Miller/ }).click()
  await expect(page).toHaveURL('/inbox/david-miller')
  const back = page.getByRole('link', { name: 'Back to conversations' })
  await expect(back).toBeFocused()
  await expect(page.getByRole('searchbox', { name: 'Search customers' })).toBeHidden()

  await back.click()
  await expect(page).toHaveURL('/inbox')
  await expect(page.getByRole('link', { name: /David Miller/ })).toBeFocused()

  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByRole('button', { name: /Waiting for human/ }).click()
  await expect(page.getByRole('heading', { name: 'Waiting for human (1)' })).toBeVisible()
})
