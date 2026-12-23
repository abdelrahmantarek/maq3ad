import { defineConfig, devices } from '@playwright/test'
import type { PanelOptions } from './e2e/support'

// Builds the panel with sample data and tests that build, so the content policy is tested too.
// With E2E_BASE_URL it uses a panel that is already running (it has to be in mock mode).
const port = process.env.E2E_PORT ?? '5310'
const running = process.env.E2E_BASE_URL
const outDir = 'node_modules/.tmp/e2e'

// Uses the Chrome that is already installed; no browser download is needed.
const desktop = { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } }
const phone = { ...desktop, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }

export default defineConfig<PanelOptions>({
  testDir: './e2e',
  outputDir: 'node_modules/.tmp/e2e-results',
  fullyParallel: true,
  workers: 3,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [['list']],
  use: {
    baseURL: running ?? `http://localhost:${port}`,
    screenshot: 'only-on-failure',
  },
  webServer: running
    ? undefined
    : {
        command: `vite build --outDir ${outDir} --emptyOutDir && vite preview --outDir ${outDir} --port ${port} --strictPort`,
        url: `http://localhost:${port}`,
        env: { VITE_API_MODE: 'mock' },
      },
  projects: [
    { name: 'ar-dark', testIgnore: /phone|layout/, use: { ...desktop, lang: 'ar', theme: 'dark' } },
    { name: 'en-light', testIgnore: /phone|layout/, use: { ...desktop, lang: 'en', theme: 'light' } },
    { name: 'phone-ar-dark', testMatch: /phone|gate/, use: { ...phone, lang: 'ar', theme: 'dark' } },
    { name: 'phone-en-light', testMatch: /phone/, use: { ...phone, lang: 'en', theme: 'light' } },
    { name: 'layout', testMatch: /layout/, use: { ...desktop, lang: 'ar', theme: 'dark' } },
  ],
})
