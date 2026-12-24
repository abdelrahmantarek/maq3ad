import { defineConfig, devices } from '@playwright/test'
import type { PanelOptions } from './e2e/support'

// Builds the panel with sample data and tests that build, so the content policy is tested too.
// With E2E_BASE_URL it uses a panel that is already running (it has to be in mock mode).
// With E2E_API_URL only the live journeys run, against that server; see e2e/live.ts.
const port = process.env.E2E_PORT ?? '5310'
const running = process.env.E2E_BASE_URL
const live = process.env.E2E_API_URL
const outDir = live ? 'node_modules/.tmp/e2e-live-build' : 'node_modules/.tmp/e2e'

// Uses the Chrome that is already installed; no browser download is needed.
const desktop = { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } }
const phone = { ...desktop, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }

export default defineConfig<PanelOptions>({
  testDir: './e2e',
  outputDir: 'node_modules/.tmp/e2e-results',
  fullyParallel: true,
  // The journeys share one server, its accounts and its rate limits.
  workers: live ? 1 : 3,
  // A real server hashes passwords and recovery codes, which takes its time on a busy machine.
  timeout: live ? 240_000 : 45_000,
  expect: { timeout: live ? 30_000 : 8_000 },
  reporter: [['list']],
  use: {
    baseURL: running ?? `http://localhost:${port}`,
    screenshot: 'only-on-failure',
    actionTimeout: live ? 30_000 : 15_000,
  },
  webServer: running
    ? undefined
    : {
        command: `vite build --outDir ${outDir} --emptyOutDir && vite preview --outDir ${outDir} --port ${port} --strictPort`,
        url: `http://localhost:${port}`,
        env: live ? { VITE_API_MODE: 'live', API_INTERNAL_URL: live } : { VITE_API_MODE: 'mock' },
      },
  projects: [
    ...(live
      ? []
      : [
          { name: 'ar-dark', testIgnore: /phone|layout|live-/, use: { ...desktop, lang: 'ar', theme: 'dark' } as const },
          { name: 'en-light', testIgnore: /phone|layout|live-/, use: { ...desktop, lang: 'en', theme: 'light' } as const },
          { name: 'phone-ar-dark', testMatch: /phone|gate|controls|builder|preview/, testIgnore: /live-/, use: { ...phone, lang: 'ar', theme: 'dark' } as const },
          { name: 'phone-en-light', testMatch: /phone|controls|builder/, use: { ...phone, lang: 'en', theme: 'light' } as const },
          { name: 'layout', testMatch: /layout/, use: { ...desktop, lang: 'ar', theme: 'dark' } as const },
        ]),
    // Skipped without a server, so nobody mistakes them for passed.
    { name: 'live-ar', testMatch: /live-/, use: { ...desktop, lang: 'ar', theme: 'dark' } },
    { name: 'live-phone-en', testMatch: /live-/, use: { ...phone, lang: 'en', theme: 'light' } },
  ],
})
