import type { Page } from '@playwright/test'
import { expect, signIn, test } from './fixtures'

const switchTo = async (page: Page, name: string) => {
  const switcher = page.getByRole('button', { name: /^Tenant:/ })
  await switcher.click()
  await page.getByRole('option', { name }).click()
  await expect(switcher).toContainText(name)
}
const table = (page: Page, name: string) => page.getByRole('table', { name })
const row = (page: Page, table: string, text: string) =>
  page.getByRole('table', { name: table }).getByRole('row', { name: new RegExp(text) })

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await signIn(page)
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Chat setup' })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Chat setup' })).toBeVisible()
  await expect(table(page, 'Inboxes')).toBeVisible()
})

test('an owner sets up an inbox, a widget site and agents', async ({ page }) => {
  // Inbox: refused before the server for a bad code, after it for a used one.
  await page.getByRole('button', { name: 'New inbox' }).click()
  const inbox = page.getByRole('dialog', { name: 'New inbox' })
  await inbox.getByLabel('Code').fill('Bad Code')
  await inbox.getByLabel('Name', { exact: true }).fill('Sales')
  await inbox.getByRole('button', { name: 'Create inbox' }).click()
  await expect(inbox.getByText('Use 2 to 40 lower-case letters, digits or hyphens.')).toBeVisible()
  await inbox.getByLabel('Code').fill('billing')
  await inbox.getByRole('button', { name: 'Create inbox' }).click()
  await expect(inbox.getByText('Another inbox already uses this code.')).toBeVisible()
  await inbox.getByLabel('Code').fill('sales')
  await inbox.getByRole('button', { name: 'Create inbox' }).click()
  await expect(inbox).toBeHidden()
  await expect(row(page, 'Inboxes', 'Sales')).toContainText('sales')

  // Rename, deactivate with confirmation, activate.
  await page.getByRole('button', { name: 'Rename Sales' }).click()
  const rename = page.getByRole('dialog', { name: 'Rename inbox' })
  await expect(rename.getByLabel('Name', { exact: true })).toHaveValue('Sales')
  await rename.getByLabel('Name', { exact: true }).fill('Sales team')
  await rename.getByRole('button', { name: 'Rename' }).click()
  await expect(row(page, 'Inboxes', 'Sales team')).toBeVisible()
  await page.getByRole('button', { name: 'Deactivate Sales team' }).click()
  const confirm = page.getByRole('dialog', { name: 'Deactivate inbox' })
  await expect(confirm).toContainText('stops receiving new conversations')
  await confirm.getByRole('button', { name: 'Deactivate' }).click()
  await expect(row(page, 'Inboxes', 'Sales team')).toContainText('Inactive')
  await page.getByRole('button', { name: 'Activate Sales team' }).click()
  await expect(row(page, 'Inboxes', 'Sales team')).toContainText('Active')

  // Widget site.
  await page.getByRole('tab', { name: 'Widget sites' }).click()
  await page.getByRole('button', { name: 'New site' }).click()
  const site = page.getByRole('dialog', { name: 'New widget site' })
  await site.getByLabel('Name', { exact: true }).fill('Shop')
  await site.getByLabel('Allowed origins').fill('https://Shop.example.test')
  await site.getByRole('button', { name: 'Create site' }).click()
  await expect(site.getByText('is not an origin')).toBeVisible()
  await site.getByLabel('Allowed origins').fill('https://shop.example.test, http://localhost:3000')
  await site.getByRole('button', { name: /^Inbox:/ }).click()
  await page.getByRole('option', { name: 'Sales team' }).click()
  await site.getByRole('button', { name: 'Create site' }).click()
  await expect(site).toBeHidden()
  await expect(row(page, 'Widget sites', 'Shop')).toContainText('Sales team')
  await expect(row(page, 'Widget sites', 'Shop')).toContainText('http://localhost:3000')

  // Key and snippet.
  await page.getByRole('button', { name: 'Widget key of Shop' }).click()
  const key = page.getByRole('dialog', { name: /Shop: widget key/ })
  const value = (await key.getByTestId('widget-key').textContent()) ?? ''
  expect(value).toMatch(/^wk_/)
  await expect(key.getByLabel('Embed snippet')).toContainText(`data-widget-key="${value}"`)
  await expect(key.getByLabel('Embed snippet')).toContainText('/embed/v1/loader.js')
  await key.getByRole('button', { name: 'Copy key' }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
  await key.getByRole('button', { name: 'Done' }).click()

  // Editing starts from what the site has now
  await page.getByRole('button', { name: 'Edit Shop' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit widget site' })
  await expect(edit.getByLabel('Name', { exact: true })).toHaveValue('Shop')
  await expect(edit.getByLabel('Allowed origins')).not.toHaveValue('')
  await edit.getByRole('button', { name: 'Cancel' }).click()

  // Disable with confirmation.
  await page.getByRole('button', { name: 'Disable Shop' }).click()
  const disable = page.getByRole('dialog', { name: 'Disable widget site' })
  await disable.getByRole('button', { name: 'Disable' }).click()
  await expect(row(page, 'Widget sites', 'Shop')).toContainText('Disabled')

  // Agents: enrol Sam, change capacity, put Sam into an inbox.
  await page.getByRole('tab', { name: 'Agents' }).click()
  await expect(table(page, 'Agents')).toBeVisible()
  await page.getByRole('button', { name: 'Enrol agent' }).click()
  const enrol = page.getByRole('dialog', { name: 'Enrol agent' })
  await enrol.getByLabel('Capacity').fill('99')
  await enrol.getByRole('button', { name: 'Enrol agent' }).click()
  await expect(enrol.getByText('Capacity is a whole number from 0 to 50.')).toBeVisible()
  await enrol.getByLabel('Capacity').fill('4')
  await enrol.getByRole('button', { name: 'Enrol agent' }).click()
  await expect(enrol).toBeHidden()
  await expect(row(page, 'Agents', 'Sam Support')).toContainText('4')

  await page.getByRole('button', { name: 'Change capacity of Sam Support' }).click()
  const capacity = page.getByRole('dialog', { name: 'Change capacity' })
  await capacity.getByLabel('Capacity').fill('2')
  await capacity.getByRole('button', { name: 'Save' }).click()
  await expect(row(page, 'Agents', 'Sam Support')).toContainText('2')

  const toggle = page.getByRole('switch', { name: 'General for Sam Support' })
  await expect(toggle).not.toBeChecked()
  await toggle.click()
  await expect(toggle).toBeChecked()
})

test('a plain member has no setup controls', async ({ page }) => {
  await switchTo(page, 'Hooli')
  await expect(page.getByText('You do not have access to this')).toBeVisible()
  await expect(page.getByRole('button', { name: 'New inbox' })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'Inboxes' })).toHaveCount(0)
})
