import { expect, signIn, test } from './fixtures'

const items = (page: import('@playwright/test').Page) =>
  page.getByRole('list', { name: 'Conversations' }).getByRole('listitem')

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await page.getByRole('link', { name: 'Inbox' }).click()
  // Side by side, the newest of your conversations opens by itself.
  await expect(page).toHaveURL(/\/inbox\/.+/)
  await expect(page.getByRole('heading', { name: 'Vera Visitor' })).toBeVisible()
})

test('opens a conversation', async ({ page }) => {
  const first = page.url()
  await page.getByRole('link', { name: /Tess Prospect/ }).click()
  await expect(page).not.toHaveURL(first)
  await expect(page.getByRole('button', { name: 'Claim this conversation' })).toBeVisible()

  await page.goBack()
  await expect(page).toHaveURL(first)
  await expect(page.getByRole('heading', { name: 'Vera Visitor' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Messages' })).toContainText('password is wrong')
})

test('sends a reply with Enter and sees the customer answer', async ({ page }) => {
  const box = page.getByRole('textbox', { name: 'Reply to Vera Visitor' })
  const messages = page.locator('[data-part="message"]')
  await expect(messages).toHaveCount(3)

  await box.press('Enter')
  await expect(messages).toHaveCount(3)

  await box.fill('First line')
  await box.press('Shift+Enter')
  await box.pressSequentially('Second line')
  await box.press('Enter')
  await expect(messages).toHaveCount(4)
  await expect(messages.last()).toContainText('Second line')
  await expect(box).toHaveValue('')

  // The demo customer answers 3 seconds later; the thread polls for it.
  await expect(messages).toHaveCount(5, { timeout: 15_000 })
  await expect(messages.last()).toContainText('That worked, thank you!')
})

test('accepts an offer, then transfers a chat and closes another', async ({ page }) => {
  const offer = page.getByRole('region', { name: 'Chat offer from Omar Customer' })
  await expect(offer).toContainText('Expires in')
  await page.getByRole('button', { name: 'Accept chat from Omar Customer' }).click()
  await expect(page.getByRole('heading', { name: 'Omar Customer' })).toBeVisible()
  await expect(offer).toBeHidden()
  await expect(page.getByRole('region', { name: 'Messages' })).toContainText('refund')

  await page.getByRole('button', { name: 'Close chat' }).click()
  const close = page.getByRole('dialog', { name: 'Close chat' })
  await close.getByRole('button', { name: 'Close chat' }).click()
  await expect(close).toBeHidden()
  await expect(page.getByRole('textbox', { name: 'Reply to Omar Customer' })).toBeHidden()
  await expect(page.getByText('This chat is closed.')).toBeVisible()

  await page.getByRole('link', { name: /Vera Visitor/ }).click()
  await page.getByRole('button', { name: 'Transfer' }).click()
  const transfer = page.getByRole('dialog', { name: 'Transfer chat' })
  await transfer.getByRole('button', { name: 'Transfer' }).click()
  await expect(transfer).toBeHidden()
  await page.getByRole('button', { name: /Waiting for an agent/ }).click()
  await expect(items(page).filter({ hasText: 'Vera Visitor' })).toHaveCount(1)
})

test('declining an offer makes it wait again', async ({ page }) => {
  await page.getByRole('button', { name: 'Decline chat from Omar Customer' }).click()
  await expect(page.getByRole('region', { name: 'Chat offer from Omar Customer' })).toBeHidden()
  await page.getByRole('button', { name: /Waiting for an agent/ }).click()
  await expect(items(page).filter({ hasText: 'Omar Customer' })).toHaveCount(1)
})

test('claims a waiting conversation', async ({ page }) => {
  await page.getByRole('button', { name: /Waiting for an agent/ }).click()
  await expect(items(page)).toHaveCount(1)
  await page.getByRole('link', { name: /Tess Prospect/ }).click()
  await page.getByRole('button', { name: 'Claim this conversation' }).click()
  await expect(page.getByRole('heading', { name: 'Tess Prospect' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Messages' })).toContainText('export my data')
})

test('filters, searches and sorts the list', async ({ page }) => {
  await page.getByRole('button', { name: /Waiting for an agent/ }).click()
  await expect(items(page)).toHaveCount(1)
  await expect(items(page)).toContainText('Tess Prospect')

  await page.getByRole('button', { name: /Closed/ }).click()
  await expect(items(page)).toHaveCount(1)
  await expect(items(page)).toContainText('Cal Caller')

  await page.getByRole('button', { name: /All open/ }).click()
  await expect(items(page)).toHaveCount(2)
  await page.getByRole('button', { name: /Change sort order/ }).click()
  await expect(items(page).first()).toContainText('Tess Prospect')

  await page.getByRole('searchbox', { name: 'Search customers' }).fill('vera')
  await expect(items(page)).toHaveCount(1)
})

test('shows the agent status and sets it', async ({ page }) => {
  const menu = page.getByRole('button', { name: /^Your status: \w+$/ })
  await expect(menu).toContainText('Online')
  await menu.click()
  await page.getByRole('menuitemcheckbox', { name: /Away/ }).click()
  await expect(menu).toContainText('Away')
  await expect(page.getByText(/you get no offers and cannot claim/)).toBeVisible()
})
