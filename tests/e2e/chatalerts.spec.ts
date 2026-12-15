import type { Page } from '@playwright/test'
import { expect, signIn, test } from './fixtures'

test.beforeEach(async ({ page }) => signIn(page))

const inboxLink = (page: Page, name: RegExp | string = /^Inbox/) => page.getByRole('link', { name })
const badge = (page: Page) => page.locator('[data-part~="nav-badge"]')
const chimes = (page: Page) => page.evaluate(() => window.__bfChimes ?? 0)

declare global {
  interface Window {
    __bfChimes?: number
  }
}

async function goTo(page: Page, name: string) {
  await page.getByRole('link', { name }).click()
}

test('the Inbox entry shows the new-chat count on another page, expanded and collapsed', async ({
  page,
}) => {
  // The demo has one open offer and one conversation with unread customer messages.
  await goTo(page, 'Team')
  await expect(page.getByRole('heading', { name: 'Team', level: 1 })).toBeVisible()
  await expect(badge(page)).toHaveText('2')
  await expect(inboxLink(page)).toHaveAccessibleName(/Inbox.*2 new/)
  await expect(page).toHaveTitle(/^\(2\) /)
  // First load never sounds.
  expect(await chimes(page)).toBe(0)

  await page.getByRole('button', { name: 'Toggle sidebar' }).click()
  await expect(inboxLink(page, 'Inbox, 2 new')).toBeVisible()
  await expect(badge(page)).toBeVisible()
  await expect(badge(page)).toHaveText('2')
  await page.getByRole('button', { name: 'Toggle sidebar' }).click()
  await expect(badge(page)).toHaveText('2')
})

test('a customer message that arrives on another page adds to the count and sounds once, then reading clears it', async ({
  page,
}) => {
  await goTo(page, 'Inbox')
  await expect(page.getByRole('heading', { name: 'Vera Visitor' })).toBeVisible()
  await page.getByRole('button', { name: 'Decline chat from Omar Customer' }).click()
  // The open thread is read by being shown: nothing is left to alert.
  await expect(badge(page)).toHaveCount(0)
  await expect(page).not.toHaveTitle(/^\(/)

  await page.getByRole('textbox', { name: 'Reply to Vera Visitor' }).fill('Hello Vera')
  await page.getByRole('textbox', { name: 'Reply to Vera Visitor' }).press('Enter')
  await goTo(page, 'Team')
  // The demo customer answers after 3 seconds.
  await expect(badge(page)).toHaveText('1', { timeout: 15_000 })
  await expect(page).toHaveTitle(/^\(1\) /)
  expect(await chimes(page)).toBe(1)

  await goTo(page, 'Inbox')
  await expect(page.getByRole('log', { name: 'Messages' })).toContainText('That worked, thank you!')
  await expect(badge(page)).toHaveCount(0)
  await expect(page).not.toHaveTitle(/^\(/)
  expect(await chimes(page)).toBe(1)
})

test('no chime for a message in the conversation that is open and showing', async ({ page }) => {
  await goTo(page, 'Inbox')
  const box = page.getByRole('textbox', { name: 'Reply to Vera Visitor' })
  await box.fill('Hello Vera')
  await box.press('Enter')
  await expect(page.getByRole('log', { name: 'Messages' })).toContainText(
    'That worked, thank you!',
    {
      timeout: 15_000,
    },
  )
  expect(await chimes(page)).toBe(0)
})

test('the sound switch is named, pressed, kept, and silences the chime', async ({ page }) => {
  const toggle = page.getByRole('button', { name: 'New chat sound' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  expect(await page.evaluate(() => localStorage.getItem('bf-chat-sound'))).toBe('{"on":false}')

  await page.reload()
  await expect(page.getByRole('button', { name: 'New chat sound' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )

  await goTo(page, 'Inbox')
  await page.getByRole('button', { name: 'Decline chat from Omar Customer' }).click()
  const box = page.getByRole('textbox', { name: 'Reply to Vera Visitor' })
  await box.fill('Hello Vera')
  await box.press('Enter')
  await goTo(page, 'Team')
  await expect(badge(page)).toHaveText('1', { timeout: 15_000 })
  expect(await chimes(page)).toBe(0)
})

test('the ticks go from sent to delivered to seen, and the customer typing shows and goes', async ({
  page,
}) => {
  await goTo(page, 'Inbox')
  const box = page.getByRole('textbox', { name: 'Reply to Vera Visitor' })
  await box.fill('Hello Vera')
  await box.press('Enter')
  const mine = page.locator('[data-author="agent"]').last()
  await expect(mine).toContainText('Hello Vera')
  await expect(mine.locator('[data-status="sent"]')).toContainText('Sent')
  await expect(mine.locator('[data-status="delivered"]')).toContainText('Delivered')
  const typing = page.getByRole('status').filter({ hasText: 'Vera Visitor is typing' })
  await expect(mine.locator('[data-status="read"]')).toContainText('Read')
  await expect(typing).toHaveCount(1)
  // The reply ends it.
  await expect(page.getByRole('log', { name: 'Messages' })).toContainText(
    'That worked, thank you!',
    {
      timeout: 15_000,
    },
  )
  await expect(typing).toHaveCount(0)
})
