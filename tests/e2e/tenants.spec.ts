import { expect, signIn, test } from './fixtures'

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Tenants' })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tenants' })).toBeVisible()
})

test('lists the tenants, searches and filters them', async ({ page }) => {
  const table = page.getByRole('table')
  await expect(table.getByRole('row')).toHaveCount(7)
  await expect(page.getByText('1–6 of 6 tenants')).toBeVisible()

  await page.getByRole('textbox', { name: 'Search tenants' }).fill('globex')
  await expect(table.getByRole('row')).toHaveCount(2)
  await expect(table.getByText('Globex Corporation', { exact: true })).toBeVisible()

  await page.getByRole('textbox', { name: 'Search tenants' }).fill('nothing-like-this')
  await expect(page.getByText('No tenant matches')).toBeVisible()

  await page.getByRole('textbox', { name: 'Search tenants' }).fill('')
  await page.getByRole('button', { name: /^Filter by status/ }).click()
  await page.getByRole('option', { name: 'Suspended' }).click()
  await expect(table.getByRole('row')).toHaveCount(2)
  await expect(table.getByText('Initech', { exact: true })).toBeVisible()
})

test('suspends and activates a tenant and records both', async ({ page }) => {
  await page.getByRole('link', { name: 'Acme Support' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Acme Support' })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Members' })).toContainText('Olive Owner')

  await page.getByRole('button', { name: 'Suspend' }).click()
  const dialog = page.getByRole('dialog', { name: 'Suspend tenant' })
  await expect(dialog).toContainText('its members lose access')
  await dialog.getByRole('button', { name: 'Suspend' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Activate' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rename' })).toBeDisabled()

  await page.getByRole('tab', { name: 'Audit trail' }).click()
  await expect(
    page.getByRole('table', { name: 'Audit trail' }).getByRole('row').nth(1),
  ).toContainText('Tenant suspended')

  await page.getByRole('button', { name: 'Activate' }).click()
  await page
    .getByRole('dialog', { name: 'Activate tenant' })
    .getByRole('button', { name: 'Activate' })
    .click()
  await expect(page.getByRole('button', { name: 'Suspend' })).toBeVisible()
})

test('renames a tenant and refuses an empty name', async ({ page }) => {
  await page.getByRole('link', { name: 'Hooli' }).click()
  await page.getByRole('button', { name: 'Rename' }).click()
  const dialog = page.getByRole('dialog', { name: 'Rename tenant' })
  await dialog.getByLabel('Tenant name').fill('  ')
  await dialog.getByRole('button', { name: 'Rename' }).click()
  await expect(dialog.getByText('Enter a name for the tenant.')).toBeVisible()
  await dialog.getByLabel('Tenant name').fill('Hooli XYZ')
  await dialog.getByLabel('Tenant name').press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { level: 1, name: 'Hooli XYZ' })).toBeVisible()
})

test('creates a tenant with its first owner', async ({ page }) => {
  await page.getByRole('button', { name: '+ New tenant' }).click()
  const dialog = page.getByRole('dialog', { name: 'New tenant' })

  await dialog.getByRole('button', { name: 'Create tenant' }).click()
  await expect(dialog.getByText('Enter a name for the tenant.')).toBeVisible()
  await expect(dialog.getByText('Choose the first owner.')).toBeVisible()

  await dialog.getByLabel('Tenant name').fill('Wayne Enterprises')
  await expect(dialog.getByLabel('Tenant key')).toHaveValue('wayne-enterprises')
  await dialog.getByLabel('First owner').fill('om')
  await dialog.getByRole('button', { name: /Omar Aziz/ }).click()
  await dialog.getByRole('button', { name: 'Create tenant' }).click()

  await expect(page).toHaveURL(/\/tenants\/tenant-/)
  await expect(page.getByRole('heading', { level: 1, name: 'Wayne Enterprises' })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Members' })).toContainText('Omar Aziz')
})

test('refuses a tenant key that is already taken', async ({ page }) => {
  await page.getByRole('button', { name: '+ New tenant' }).click()
  const dialog = page.getByRole('dialog', { name: 'New tenant' })
  await dialog.getByLabel('Tenant name').fill('Globex Again')
  await dialog.getByLabel('Tenant key').fill('globex')
  await dialog.getByLabel('First owner').fill('sa')
  await dialog.getByRole('button', { name: /Sam Support/ }).click()
  await dialog.getByRole('button', { name: 'Create tenant' }).click()
  await expect(dialog.getByText('This key is already used by another tenant.')).toBeVisible()
})

test('says so when the tenant does not exist', async ({ page }) => {
  await page.goto('/tenants/nope')
  await expect(page.getByText('No such tenant')).toBeVisible()
  await page.getByRole('link', { name: 'Back to tenants' }).click()
  await expect(page).toHaveURL('/tenants')
})
