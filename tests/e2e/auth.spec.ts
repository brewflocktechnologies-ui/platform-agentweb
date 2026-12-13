import { expect, signIn, test } from './fixtures'

test('a signed-out visitor is sent to log in', async ({ page }) => {
  await page.goto('/inbox')
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible()
  await expect(page).toHaveTitle(/Log in/)
})

test('a production build prefills nothing', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('textbox', { name: 'Email or username' })).toHaveValue('')
  await expect(page.getByLabel('Password')).toHaveValue('')
})

test('logging in needs both fields', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('textbox', { name: 'Email or username' }).fill('alex@brewflock.ai')
  await page.getByRole('button', { name: 'Log In →' }).click()
  await expect(page).toHaveURL('/login')

  await page.getByLabel('Password').fill('not-a-real-password')
  await page.getByLabel('Password').press('Enter')
  await expect(page).toHaveURL('/agents')
})

test('switches to sign up and creates an account', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('link', { name: 'Sign Up' }).click()
  await expect(page).toHaveURL('/signup')
  await expect(page.getByRole('heading', { name: 'Join Brewflock' })).toBeFocused()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Build your AI')

  await page.getByRole('textbox', { name: 'Full name' }).fill('Alex Morgan')
  await page.getByRole('textbox', { name: 'Email or username' }).fill('alex@brewflock.ai')
  await page.getByLabel('Password').fill('not-a-real-password')
  await page.getByRole('button', { name: 'Create Account →' }).click()
  await expect(page).toHaveURL('/agents')
})

test('a single sign-on button signs in', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'GitHub' }).click()
  await expect(page).toHaveURL('/agents')
})

test('the theme is remembered across a reload', async ({ page }) => {
  await page.goto('/login')
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  await page.getByRole('button', { name: 'Switch theme' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
})

test('stays signed in across a reload, and logs out', async ({ page }) => {
  await signIn(page)
  await page.reload()
  await expect(page).toHaveURL('/agents')

  await page.getByRole('button', { name: /account menu/i }).click()
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page).toHaveURL('/login')
  await page.goto('/agents')
  await expect(page).toHaveURL('/login')
})

test('an unknown address shows the not-found page', async ({ page }) => {
  await page.goto('/nowhere')
  await expect(page).toHaveTitle(/Page not found/)
  // Signed out, so the way back leads to the sign-in screen.
  await page.getByRole('link', { name: 'Back to the inbox' }).click()
  await expect(page).toHaveURL('/login')
})
