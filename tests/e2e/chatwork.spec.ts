import { expect, signIn, test } from './fixtures'

test.beforeEach(async ({ page }) => signIn(page))

test('a refused claim is explained: set yourself available first', async ({ page }) => {
  await page.getByRole('link', { name: 'Inbox' }).click()
  await expect(page.getByRole('heading', { name: 'Vera Visitor' })).toBeVisible()
  const menu = page.getByRole('button', { name: /^Your status: \w+$/ })
  await menu.click()
  await page.getByRole('menuitemcheckbox', { name: /Busy/ }).click()
  await expect(menu).toContainText('Busy')

  await page.getByRole('link', { name: /Tess Prospect/ }).click()
  await page.getByRole('button', { name: 'Claim this conversation' }).click()
  await expect(
    page.getByText('You cannot take this now: set yourself available first.').first(),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Claim this conversation' })).toBeVisible()
})

test('an offer that runs out disappears with a note', async ({ page }) => {
  test.setTimeout(75_000)
  await page.getByRole('link', { name: 'Inbox' }).click()
  const offer = page.getByRole('region', { name: 'Chat offer from Omar Customer' })
  await expect(offer).toBeVisible()
  // The offer lasts 30 seconds from the first look at the inbox.
  await expect(offer).toBeHidden({ timeout: 45_000 })
  await expect(page.getByText('The offer from Omar Customer expired.').first()).toBeVisible()
})
