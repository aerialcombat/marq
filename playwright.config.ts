import { defineConfig, devices } from '@playwright/test'

// E2E_PORT lets parallel checkouts (worktrees) each test their own code.
const port = Number(process.env.E2E_PORT ?? 1420)

// End-to-end tests drive the real frontend in the browser harness
// (test/harness), with Tauri's IPC mocked and an in-memory file system.
// The web viewer (web/index.html) is tested in Chromium (File System Access)
// and WebKit (download fallback) from test/web.
export default defineConfig({
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 1100, height: 800 },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', testDir: 'test/e2e', use: { ...devices['Desktop Chrome'] } },
    { name: 'web-chromium', testDir: 'test/web', use: { ...devices['Desktop Chrome'] } },
    { name: 'web-webkit', testDir: 'test/web', use: { ...devices['Desktop Safari'] } },
  ],
  outputDir: '.derived/e2e-results',
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    url: `http://localhost:${port}/test/harness/`,
    reuseExistingServer: true,
  },
})
