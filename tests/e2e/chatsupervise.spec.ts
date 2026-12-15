import { expect, signIn, test } from './fixtures'

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await page.goto('/chat/supervise')
})

const rows = (page: import('@playwright/test').Page) =>
  page.getByRole('table', { name: 'Conversations' }).locator('tbody tr')

test('an admin sees every open conversation, filters and reads the closed ones', async ({
  page,
}) => {
  await expect(rows(page)).toHaveCount(3)
  await expect(rows(page).filter({ hasText: 'Vera Visitor' })).toContainText('With Alex Morgan')
  await expect(rows(page).filter({ hasText: 'Omar Customer' })).toContainText('Offered')
  await expect(rows(page).filter({ hasText: 'Tess Prospect' })).toContainText('Queued')

  await page.getByRole('button', { name: 'Inbox: All inboxes' }).click()
  await page.getByRole('option', { name: 'Billing' }).click()
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText('Omar Customer')

  await page.getByRole('button', { name: 'Show: Open' }).click()
  await page.getByRole('option', { name: 'Closed' }).click()
  await expect(page.getByText('No closed conversations')).toBeVisible()
  await page.getByRole('button', { name: 'Inbox: Billing' }).click()
  await page.getByRole('option', { name: 'All inboxes' }).click()
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText('Cal Caller')
})

test('shows every agent with live load, connection and inboxes', async ({ page }) => {
  await page.getByRole('tab', { name: 'Agents' }).click()
  const agents = page.getByRole('table', { name: 'Agents and their load' }).locator('tbody tr')
  await expect(agents).toHaveCount(2)
  await expect(agents.filter({ hasText: 'Alex Morgan' })).toContainText('2 / 3 chats')
  await expect(agents.filter({ hasText: 'Alex Morgan' })).toContainText('Available')
  await expect(agents.filter({ hasText: 'Alex Morgan' })).toContainText('General, Billing')
  await expect(agents.filter({ hasText: 'Olive Owner' })).toContainText('0 / 2 chats')
  await expect(agents.filter({ hasText: 'Olive Owner' })).toContainText('Not connected')
})

test('reads a conversation without a reply box and closes it after confirming', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Open Cannot sign in from Vera Visitor' }).click()
  await expect(page.getByText('Hi, I cannot sign in to my account.')).toBeVisible()
  await expect(page.getByText('Hello Vera, let me look into it.')).toBeVisible()
  await expect(page.getByRole('textbox')).toHaveCount(0)

  await page.getByRole('button', { name: 'Close conversation' }).click()
  const dialog = page.getByRole('dialog', { name: 'Close conversation' })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Hi, I cannot sign in to my account.')).toBeVisible()

  await page.getByRole('button', { name: 'Close conversation' }).click()
  await page
    .getByRole('dialog', { name: 'Close conversation' })
    .getByRole('button', { name: 'Close conversation' })
    .click()
  await expect(rows(page)).toHaveCount(2)
  await page.getByRole('button', { name: 'Show: Open' }).click()
  await page.getByRole('option', { name: 'Closed' }).click()
  // The kit select closes on pointer down, so the click can land on the row now under it:
  // either the closed list or already the thread is shown.
  const open = page.getByRole('button', { name: 'Open Cannot sign in from Vera Visitor' })
  const thread = page.getByText('Closed by a supervisor').first()
  await expect(open.or(thread)).toBeVisible()
  if (await open.isVisible()) await open.click()
  await expect(page.getByText('Closed by a supervisor').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close conversation' })).toHaveCount(0)
})

test('moves a conversation to another inbox', async ({ page }) => {
  await page
    .getByRole('button', { name: 'Open How do I export my data? from Tess Prospect' })
    .click()
  await expect(page.getByText('General · ').first()).toBeVisible()
  await page.getByRole('button', { name: 'Move to inbox' }).click()
  const dialog = page.getByRole('dialog', { name: 'Move to another inbox' })
  await expect(dialog.getByRole('button', { name: 'Inbox: Billing' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Move' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Billing · ').first()).toBeVisible()
})

test('a plain member is told there is no access', async ({ page }) => {
  await page.getByRole('button', { name: /^Tenant:/ }).click()
  await page.getByRole('option', { name: 'Hooli' }).click()
  await expect(page.getByText('You do not have access to this')).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Agents' })).toHaveCount(0)
})

test('the Human Agents page lists the real agents and searches them', async ({ page }) => {
  await page.goto('/people')
  const table = page.getByRole('table', { name: 'Human agents' })
  const agents = table.locator('tbody tr')
  await expect(agents).toHaveCount(2)
  await expect(agents.filter({ hasText: 'Alex Morgan' })).toContainText('2 / 3 chats')

  const search = page.getByRole('searchbox', { name: 'Search people' })
  await search.fill('olive')
  await expect(agents).toHaveCount(1)
  await expect(agents).toContainText('Olive Owner')
  await search.fill('nobody at all')
  await expect(table).toContainText('No people match your search.')
})

test('the Human Agents page tells a member only supervisors see it', async ({ page }) => {
  await page.getByRole('button', { name: /^Tenant:/ }).click()
  await page.getByRole('option', { name: 'Hooli' }).click()
  await page.goto('/people')
  await expect(page.getByText('You do not have access to this')).toBeVisible()
})
