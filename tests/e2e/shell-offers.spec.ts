import { expect, signIn, test } from './fixtures'

test('an offer shows once on every page, from one heartbeat worker, and can be accepted there', async ({
  page,
}) => {
  const workers: string[] = []
  page.on('worker', (worker) => workers.push(worker.url()))
  await signIn(page)
  const offer = page.getByRole('region', { name: 'Chat offer from Omar Customer' })
  await expect(offer).toHaveCount(1)

  await page.getByRole('link', { name: /^Inbox/ }).click()
  await expect(page.getByRole('heading', { name: 'Vera Visitor' })).toBeVisible()
  await expect(offer).toHaveCount(1)

  await page.getByRole('link', { name: 'Team' }).click()
  await expect(page.getByRole('heading', { name: 'Team', level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Accept chat from Omar Customer' }).click()
  await expect(page).toHaveURL(/\/inbox\//)
  await expect(page.getByRole('heading', { name: 'Omar Customer' })).toBeVisible()
  await expect(offer).toHaveCount(0)
  expect(workers).toHaveLength(1)
})
