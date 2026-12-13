import { expect, signIn, test } from './fixtures'

test.beforeEach(async ({ page }) => signIn(page))

test('creates an agent', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(4)
  await page.getByRole('button', { name: '+ Create Agent' }).click()
  const dialog = page.getByRole('dialog', { name: 'Create AI Agent' })

  await dialog.getByRole('button', { name: 'Create Agent' }).click()
  await expect(dialog.getByText('Enter a name for the agent.')).toBeVisible()

  await dialog.getByLabel('Agent Name').fill('Onboarding Agent')
  await dialog.getByLabel('Description').press('Enter')
  await expect(dialog).toBeHidden()

  await expect(page.getByRole('heading', { name: 'Onboarding Agent' })).toBeVisible()
  await expect(page.getByText('Custom autonomous workspace assistant.')).toBeVisible()
  // The count on the first card follows.
  await expect(page.getByText('Active AI Agents').locator('..')).toContainText('5')
})

test('closes the dialog without creating', async ({ page }) => {
  const open = page.getByRole('button', { name: '+ Create Agent' })
  await open.click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(open).toBeFocused()

  await open.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('says that configuring is not available', async ({ page }) => {
  await page.getByRole('button', { name: 'Configure → Research Agent' }).click()
  await expect(page.getByText('Settings for Research Agent').first()).toBeVisible()
})

test('searches people and switches tabs', async ({ page }) => {
  await page.getByRole('link', { name: 'Human Agents' }).click()
  const table = page.getByRole('table')
  const rows = table.locator('tbody tr')
  await expect(rows).toHaveCount(4)

  const search = page.getByRole('searchbox', { name: 'Search people' })
  await search.fill('billing')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Jordan Taylor')
  await search.fill('nobody at all')
  await expect(table).toContainText('No people match your search.')

  await page.getByRole('tab', { name: 'Teams' }).click()
  await expect(page.getByRole('tabpanel')).toContainText('not part of this version')

  await page.getByRole('button', { name: '+ Invite agent' }).click()
  await expect(page.getByText('Invite link copied').first()).toBeVisible()
})
