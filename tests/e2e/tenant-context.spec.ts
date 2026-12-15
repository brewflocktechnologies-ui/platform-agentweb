import { expect, signIn, test } from './fixtures'

test.beforeEach(async ({ page }) => signIn(page))

const switcher = (page: import('@playwright/test').Page) =>
  page.getByRole('button', { name: /^Tenant:/ })
const nav = (page: import('@playwright/test').Page) =>
  page.getByRole('navigation', { name: 'Workspace' })

test('starts in the first tenant, switches, and remembers the choice', async ({ page }) => {
  await expect(switcher(page)).toContainText('Acme Support')

  await switcher(page).click()
  await page.getByRole('option', { name: 'Globex Corporation' }).click()
  await expect(switcher(page)).toContainText('Globex Corporation')

  await page.reload()
  await expect(switcher(page)).toContainText('Globex Corporation')
})

test('offers the team page by role: owner and admin yes, member no', async ({ page }) => {
  // Alex is an owner of Acme, an admin of Globex and a member of Hooli
  await expect(nav(page).getByRole('link', { name: 'Team' })).toBeVisible()

  await switcher(page).click()
  await page.getByRole('option', { name: 'Globex Corporation' }).click()
  await expect(nav(page).getByRole('link', { name: 'Team' })).toBeVisible()

  await switcher(page).click()
  await page.getByRole('option', { name: 'Hooli' }).click()
  await expect(switcher(page)).toContainText('Hooli')
  await expect(nav(page).getByRole('link', { name: 'Team' })).toHaveCount(0)
  await expect(nav(page).getByRole('link', { name: 'Organizations' })).toBeVisible()
})
