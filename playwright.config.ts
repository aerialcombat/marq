import { defineConfig, devices } from '@playwright/test'

// E2E_PORT lets parallel checkouts (worktrees) each test their own code.
const port = Number(process.env.E2E_PORT ?? 1420)

// End-to-end tests drive the real frontend in the browser harness
// (test/harness), with Tauri's IPC mocked and an in-memory file system.
export default defineConfig({
  testDir: 'test/e2e',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 1100, height: 800 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  outputDir: '.derived/e2e-results',
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    url: `http://localhost:${port}/test/harness/`,
    reuseExistingServer: true,
  },
})
