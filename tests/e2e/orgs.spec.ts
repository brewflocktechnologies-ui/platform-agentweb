import type { Page } from '@playwright/test'
import { expect, signIn, test } from './fixtures'

async function openOrganizations(page: Page) {
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Organizations' })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Organizations' })).toBeVisible()
}

async function switchTenant(page: Page, name: string) {
  await page.getByRole('button', { name: /^Tenant:/ }).click()
  await page.getByRole('option', { name }).click()
  await expect(page.getByRole('button', { name: `Tenant: ${name}` })).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await openOrganizations(page)
})

test('an owner builds an organization, a workspace and memberships', async ({ page }) => {
  await page.getByRole('button', { name: '+ New organization' }).click()
  const create = page.getByRole('dialog', { name: 'New organization' })
  await create.getByRole('button', { name: 'Create organization' }).click()
  await expect(create.getByText('Enter a name for the organization.')).toBeVisible()
  await create.getByLabel('Organization name').fill('Sales')
  await create.getByRole('button', { name: 'Create organization' }).click()

  await expect(page).toHaveURL(/\/organizations\/org-/)
  await expect(page.getByRole('heading', { level: 1, name: 'Sales' })).toBeVisible()
  await expect(page.getByText('No workspaces')).toBeVisible()

  await page.getByRole('button', { name: 'New workspace' }).click()
  const workspace = page.getByRole('dialog', { name: 'New workspace' })
  await workspace.getByLabel('Workspace name').fill('Inbound')
  await workspace.getByRole('button', { name: 'Create workspace' }).click()
  await expect(page).toHaveURL(/\/workspaces\/workspace-/)
  await expect(page.getByRole('heading', { level: 1, name: 'Inbound' })).toBeVisible()

  // A workspace takes only people who are in its organization, so add to the organization first.
  await page
    .getByRole('navigation', { name: 'Path to this workspace' })
    .getByRole('link', { name: 'Sales' })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sales' })).toBeVisible()
  await page.getByRole('tab', { name: 'Members' }).click()
  await page.getByRole('button', { name: 'Add member' }).click()
  const add = page.getByRole('dialog', { name: 'Add member' })
  await add.getByRole('button', { name: /^Person:/ }).click()
  await page.getByRole('option', { name: /Sam Support/ }).click()
  await add.getByRole('button', { name: 'Add member' }).click()
  await expect(page.getByRole('table', { name: 'Members' })).toContainText('Sam Support')

  await page.getByRole('button', { name: /^Role of Sam Support/ }).click()
  await page.getByRole('option', { name: 'Admin' }).click()
  await expect(page.getByRole('button', { name: 'Role of Sam Support: Admin' })).toBeVisible()

  await page.getByRole('button', { name: 'Remove Sam Support' }).click()
  const remove = page.getByRole('dialog', { name: 'Remove member' })
  await expect(remove).toContainText('all its workspaces')
  await remove.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByRole('table', { name: 'Members' })).toContainText('Removed')
})

test('archiving asks for confirmation, says it is final and leaves no actions', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Billing' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Billing' })).toBeVisible()
  await page.getByRole('button', { name: 'Archive' }).click()
  const dialog = page.getByRole('dialog', { name: 'Archive organization' })
  await expect(dialog).toContainText('Archiving is final')
  await dialog.getByRole('button', { name: 'Archive' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('this organization cannot be changed any more')).toBeVisible()
  for (const name of ['Rename', 'Suspend', 'Activate', 'Archive', 'New workspace']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  }
})

test('suspends and activates an organization and blocks new workspaces while closed', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Support EMEA' }).click()
  await expect(page.getByRole('table', { name: 'Workspaces' })).toContainText('Tier 1')
  await page.getByRole('button', { name: 'Suspend' }).click()
  await page
    .getByRole('dialog', { name: 'Suspend organization' })
    .getByRole('button', { name: 'Suspend' })
    .click()
  await expect(page.getByRole('button', { name: 'Activate' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rename' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'New workspace' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Activate' }).click()
  await page
    .getByRole('dialog', { name: 'Activate organization' })
    .getByRole('button', { name: 'Activate' })
    .click()
  await expect(page.getByRole('button', { name: 'Suspend' })).toBeVisible()
})

test('shows my workspaces and opens one with a way back to its organization', async ({ page }) => {
  await page.getByRole('tab', { name: 'My workspaces' }).click()
  const table = page.getByRole('table', { name: 'My workspaces' })
  await expect(table).toContainText('Tier 1')
  await expect(table).not.toContainText('Tier 2')
  await table.getByRole('link', { name: 'Tier 1' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tier 1' })).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Path to this workspace' })
    .getByRole('link', { name: 'Support EMEA' })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Support EMEA' })).toBeVisible()
})

test('a member sees only their own organization and no management controls', async ({ page }) => {
  await switchTenant(page, 'Hooli')
  const table = page.getByRole('table', { name: 'Organizations' })
  await expect(table.getByRole('row')).toHaveCount(2)
  await expect(table).toContainText('Hooli Support')
  await expect(table).not.toContainText('Hooli Legal')
  await expect(page.getByRole('button', { name: '+ New organization' })).toHaveCount(0)
  await table.getByRole('link', { name: 'Hooli Support' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Hooli Support' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Members' })).toHaveCount(0)
  for (const name of ['Rename', 'Suspend', 'Archive', 'New workspace']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  }
})

test('says so when the organization or workspace does not exist', async ({ page }) => {
  await page.goto('/organizations/nope')
  await expect(page.getByText('No such organization')).toBeVisible()
  await page.getByRole('link', { name: 'Back to organizations' }).click()
  await expect(page).toHaveURL('/organizations')
  await page.goto('/workspaces/nope')
  await expect(page.getByText('No such workspace')).toBeVisible()
})
