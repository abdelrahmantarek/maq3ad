import { defineConfig, devices } from '@playwright/test'

// Uses the Chrome that is already installed; no browser download is needed.
// Start the panel first, then: E2E_BASE_URL=http://localhost:5310 pnpm e2e
export default defineConfig({
  testDir: './e2e',
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5310',
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
})
