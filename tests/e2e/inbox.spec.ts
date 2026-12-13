import { expect, signIn, test } from './fixtures'

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await page.getByRole('link', { name: 'Inbox' }).click()
  await expect(page).toHaveURL('/inbox/sarah-jenkins')
})

test('opens a conversation', async ({ page }) => {
  await page.getByRole('link', { name: /David Miller/ }).click()
  await expect(page).toHaveURL('/inbox/david-miller')
  await expect(page.getByRole('region', { name: 'Messages' })).toContainText('invoice #4092')

  await page.goBack()
  await expect(page).toHaveURL('/inbox/sarah-jenkins')
  await expect(page.getByRole('heading', { name: 'Sarah Jenkins' })).toBeVisible()
})

test('sends a reply with Enter, with Shift+Enter for a new line', async ({ page }) => {
  const box = page.getByRole('textbox', { name: 'Reply to Sarah Jenkins' })
  const messages = page.locator('[data-part="message"]')
  await expect(messages).toHaveCount(3)

  await box.press('Enter')
  await expect(messages).toHaveCount(3)

  await box.fill('First line')
  await box.press('Shift+Enter')
  await box.pressSequentially('Second line')
  await box.press('Enter')
  await expect(messages).toHaveCount(4)
  await expect(messages.last()).toContainText('First line')
  await expect(messages.last()).toContainText('Second line')
  await expect(box).toHaveValue('')
  await expect(page.getByRole('link', { name: /Sarah Jenkins/ })).toContainText('First line')
})

test('takes over a chat', async ({ page }) => {
  await page.getByRole('button', { name: 'Take over chat' }).click()
  await expect(page.locator('[data-part="handoff-notice"]')).toContainText(
    'took over this conversation',
  )
  await expect(page.getByText('Web chat · Assigned to Alex Morgan')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Take over chat' })).toBeHidden()
  await expect(page.getByRole('button', { name: /Your inbox/ })).toContainText('2')
})

test('filters, searches and sorts the list', async ({ page }) => {
  const items = page.getByRole('list', { name: 'Conversations' }).getByRole('listitem')

  await page.getByRole('button', { name: /Waiting for human/ }).click()
  await expect(items).toHaveCount(1)
  await expect(items).toContainText('David Miller')

  await page.getByRole('button', { name: /Resolved by AI/ }).click()
  await expect(page.getByRole('heading', { name: 'Resolved by AI (18)' })).toBeVisible()

  await page.getByRole('button', { name: /All open/ }).click()
  await page.getByRole('button', { name: /Newest/ }).click()
  await expect(items.first()).toContainText('Claire Brooks')

  await page.getByRole('searchbox', { name: 'Search customers' }).fill('sarah')
  await expect(items).toHaveCount(1)
})
