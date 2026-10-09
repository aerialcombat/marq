import { defineConfig, devices } from '@playwright/test'

// End-to-end tests drive the real frontend in the browser harness
// (test/harness), with Tauri's IPC mocked and an in-memory file system.
export default defineConfig({
  testDir: 'test/e2e',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:1420',
    viewport: { width: 1100, height: 800 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  outputDir: '.derived/e2e-results',
  webServer: {
    command: 'npx vite --port 1420 --strictPort',
    url: 'http://localhost:1420/test/harness/',
    reuseExistingServer: true,
  },
})
