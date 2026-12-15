import type { Page } from '@playwright/test'
import { expect, signIn, test } from './fixtures'

async function openPlan(page: Page) {
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: /^Plan/ })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Plan and support' })).toBeVisible()
}
async function switchTo(page: Page, name: string) {
  await page.getByRole('button', { name: /^Tenant:/ }).click()
  await page.getByRole('option', { name }).click()
}

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await openPlan(page)
})

test('an owner sees the plan and why a capability cannot be used', async ({ page }) => {
  await expect(page.getByText('Professional', { exact: true })).toBeVisible()
  const table = page.getByRole('table', { name: 'Capabilities' })
  await expect(table.getByRole('row', { name: /AI-first human handoff/ })).toContainText(
    'Not rolled out yet',
  )
  await expect(table.getByRole('row', { name: /Enterprise SAML/ })).toContainText(
    'Not in your plan',
  )
  await expect(table.getByRole('row', { name: /Human-to-human support/ })).toContainText('Usable')
})

test('an owner changes the support mode after confirming', async ({ page }) => {
  await expect(page.getByText('AI first, then a person').first()).toBeVisible()
  await page.getByRole('button', { name: /^New support mode/ }).click()
  await page.getByRole('option', { name: 'Human only' }).click()
  await page.getByRole('button', { name: 'Change mode' }).click()
  const dialog = page.getByRole('dialog', { name: 'Change support mode' })
  await expect(dialog).toContainText('People answer every conversation.')
  await dialog.getByRole('button', { name: 'Change mode' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Current mode')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Change mode' })).toBeDisabled()
})

test('a mode the plan does not include is refused and explained', async ({ page }) => {
  await switchTo(page, 'Globex Corporation')
  await expect(page.getByText('Starter', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^New support mode/ }).click()
  await page.getByRole('option', { name: 'AI only' }).click()
  await expect(page.getByText(/Your plan does not include AI-only support/)).toBeVisible()
  await page.getByRole('button', { name: 'Change mode' }).click()
  const dialog = page.getByRole('dialog', { name: 'Change support mode' })
  await dialog.getByRole('button', { name: 'Change mode' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Ask your administrator to upgrade')
})

test('a member sees the plan but has no controls', async ({ page }) => {
  await switchTo(page, 'Hooli')
  await expect(page.getByText('Enterprise', { exact: true })).toBeVisible()
  await expect(page.getByText(/changing it needs an owner or an admin/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Change mode' })).toHaveCount(0)
})

test('a platform administrator changes a tenant plan and the tenant then sees it', async ({
  page,
}) => {
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Tenants' })
    .click()
  await page.getByRole('link', { name: 'Globex Corporation' }).click()
  await page.getByRole('tab', { name: 'Plan' }).click()
  await expect(page.getByText('Starter', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Change plan' }).click()
  const dialog = page.getByRole('dialog', { name: 'Change plan' })
  await expect(dialog).toContainText('changes what Globex Corporation can use at once')
  await dialog.getByRole('button', { name: /^Plan:/ }).click()
  await page.getByRole('option', { name: 'Professional' }).click()
  await dialog.getByRole('button', { name: 'Change plan' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Professional', { exact: true })).toBeVisible()

  await switchTo(page, 'Globex Corporation')
  await openPlan(page)
  await expect(page.getByText('Professional', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('table', { name: 'Capabilities' }).getByRole('row', { name: /AI-only support/ }),
  ).toContainText('Usable')
})
