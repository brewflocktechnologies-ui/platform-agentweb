import type { Page } from '@playwright/test'
import { expect, signIn, test } from './fixtures'

const switcher = (page: Page) => page.getByRole('button', { name: /^Tenant:/ })
const switchTo = async (page: Page, name: string) => {
  await switcher(page).click()
  await page.getByRole('option', { name }).click()
  await expect(switcher(page)).toContainText(name)
}
const table = (page: Page) => page.getByRole('table', { name: 'Team' })
const row = (page: Page, name: string) => table(page).getByRole('row', { name: new RegExp(name) })

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Team' })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Your team' })).toBeVisible()
})

test('shows the tenant and its team, with the signed-in person marked', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 2, name: 'Acme Support' })).toBeVisible()
  await expect(page.getByText('Key acme-support')).toBeVisible()
  await expect(table(page).getByRole('row')).toHaveCount(5)
  await expect(row(page, 'Alex Morgan')).toContainText('You')
  await expect(page.getByText('1–4 of 4 members')).toBeVisible()
})

test('an owner renames the tenant and the switcher follows', async ({ page }) => {
  await page.getByRole('button', { name: 'Rename' }).click()
  const dialog = page.getByRole('dialog', { name: 'Rename tenant' })
  await dialog.getByLabel('Tenant name').fill('  ')
  await dialog.getByRole('button', { name: 'Rename' }).click()
  await expect(dialog.getByText('Enter a name for the tenant.')).toBeVisible()
  await dialog.getByLabel('Tenant name').fill('Acme Care')
  await dialog.getByLabel('Tenant name').press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { level: 2, name: 'Acme Care' })).toBeVisible()
  await expect(switcher(page)).toContainText('Acme Care')
})

test('an owner adds a member found by their whole e-mail address', async ({ page }) => {
  await page.getByRole('button', { name: 'Add member' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add member' })

  await dialog.getByRole('button', { name: 'Add member' }).click()
  await expect(
    dialog.getByText('Find the person by their whole e-mail address first.'),
  ).toBeVisible()

  await dialog.getByLabel('E-mail address').fill('omar@example')
  await dialog.getByRole('button', { name: 'Find' }).click()
  await expect(dialog.getByText('No one has signed in with that address yet.')).toBeVisible()

  await dialog.getByLabel('E-mail address').fill('OMAR@example.test')
  await dialog.getByRole('button', { name: 'Find' }).click()
  await expect(dialog.getByRole('status')).toContainText('Omar Aziz')

  await dialog.getByRole('button', { name: 'Add member' }).click()
  await expect(dialog).toBeHidden()
  await expect(row(page, 'Omar Aziz')).toContainText('Member')
  await expect(page.getByText('1–5 of 5 members')).toBeVisible()
})

test('an owner changes a role and removes a member, and cannot remove themselves', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Change role of Sam Support' }).click()
  const change = page.getByRole('dialog', { name: 'Change role' })
  await change.getByRole('button', { name: /^Role:/ }).click()
  await page.getByRole('option', { name: 'Admin' }).click()
  await change.getByRole('button', { name: 'Change role' }).click()
  await expect(change).toBeHidden()
  await expect(row(page, 'Sam Support')).toContainText('Admin')

  await page.getByRole('button', { name: 'Remove Priya Patel' }).click()
  const remove = page.getByRole('dialog', { name: 'Remove member' })
  await expect(remove).toContainText('loses access')
  await remove.getByRole('button', { name: 'Remove' }).click()
  await expect(remove).toBeHidden()
  await expect(row(page, 'Priya Patel')).toContainText('Removed')
  await expect(page.getByRole('button', { name: 'Remove Priya Patel' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Remove Alex Morgan' }).click()
  await expect(
    page
      .locator('[data-slot="title"], [data-slot="description"]')
      .filter({ hasText: 'You cannot remove yourself' })
      .first(),
  ).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Remove member' })).toHaveCount(0)
})

test('refuses to leave the tenant without an owner', async ({ page }) => {
  await page.getByRole('button', { name: 'Change role of Alex Morgan' }).click()
  const change = page.getByRole('dialog', { name: 'Change role' })
  await change.getByRole('button', { name: /^Role:/ }).click()
  await page.getByRole('option', { name: 'Member' }).click()
  await change.getByRole('button', { name: 'Change role' }).click()
  await expect(
    page
      .locator('[data-slot="description"]')
      .filter({ hasText: 'A tenant needs at least one owner' }),
  ).toBeVisible()
})

test('an admin cannot rename or touch an owner, and a member has no access', async ({ page }) => {
  await switchTo(page, 'Globex Corporation')
  await expect(page.getByRole('heading', { level: 2, name: 'Globex Corporation' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rename' })).toHaveCount(0)
  await expect(row(page, 'Omar Aziz')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Change role of Omar Aziz' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Remove Omar Aziz' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Remove Sam Support' })).toBeVisible()

  await page.getByRole('button', { name: 'Add member' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add member' })
  await dialog.getByRole('button', { name: /^Role:/ }).click()
  await expect(page.getByRole('option', { name: 'Owner' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()

  await switchTo(page, 'Hooli')
  await expect(page.getByText('You do not have access to this')).toBeVisible()
  await expect(table(page)).toHaveCount(0)
})
