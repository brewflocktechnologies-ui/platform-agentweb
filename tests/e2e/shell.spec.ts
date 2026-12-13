import { expect, signIn, test } from './fixtures'

test.beforeEach(async ({ page }) => signIn(page))

test('moves between the three pages', async ({ page }) => {
  const nav = page.getByRole('navigation', { name: 'Workspace' })
  await nav.getByRole('link', { name: 'Human Agents' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Human Agents' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Human Agents' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await nav.getByRole('link', { name: 'Inbox' }).click()
  await expect(page).toHaveURL(/\/inbox\//)
  await nav.getByRole('link', { name: 'AI Agents' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'AI Agents' })).toBeVisible()
})

test('collapses the sidebar and remembers it', async ({ page }) => {
  const toggle = page.getByRole('button', { name: 'Toggle sidebar' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  // Icons only, but each link keeps its name.
  await expect(page.getByRole('link', { name: 'Human Agents' })).toBeVisible()
})

test('reads and clears notifications', async ({ page }) => {
  await page.getByRole('button', { name: 'Notifications, unread' }).click()
  const panel = page.getByRole('region', { name: 'Notifications', exact: true })
  await expect(panel.getByRole('listitem')).toHaveCount(4)

  await panel.getByRole('tab', { name: 'Unread' }).click()
  await expect(panel.getByRole('listitem')).toHaveCount(2)
  await panel.getByRole('button', { name: 'Mark all read' }).click()
  await expect(panel.getByText('No unread notifications.')).toBeVisible()

  await panel.getByRole('button', { name: 'Clear all' }).click()
  await expect(panel.getByText('All caught up')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeFocused()
})

test('goes offline and back', async ({ page }) => {
  await page.getByRole('button', { name: /Your status: Online/ }).click()
  await expect(page.getByRole('button', { name: /Your status: Offline/ })).toBeVisible()
  await page.getByRole('button', { name: /Offline.*account menu/i }).click()
  await page.getByRole('button', { name: /Go online/ }).click()
  await expect(page.getByRole('button', { name: /Your status: Online/ })).toBeVisible()
})
