import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    setupFiles: ['test/setup.ts'],
    // Real-corpus runs (FIDELITY_CORPUS) can include multi-megabyte files.
    execArgv: ['--max-old-space-size=8192'],
  },
})
