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
