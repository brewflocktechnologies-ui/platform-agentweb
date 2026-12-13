import { defineConfig, devices } from '@playwright/test'

const URL = 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { baseURL: URL, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      testIgnore: /mobile\.spec/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    { name: 'mobile', testMatch: /mobile\.spec/, use: { ...devices['Pixel 7'] } },
  ],
  // Tests run against the production build.
  webServer: {
    command: 'pnpm build && pnpm preview --host 127.0.0.1 --port 4173 --strictPort',
    url: URL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
