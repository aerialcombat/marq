import { defineConfig } from 'vite'

// The web viewer (marq.lol): a static site built from web/index.html into
// dist-web/. Relative asset paths so it can be hosted under any path.
export default defineConfig({
  root: 'web',
  base: './',
  clearScreen: false,
  server: { port: 1431, strictPort: true },
  preview: { port: 1431, strictPort: true },
  build: {
    outDir: '../dist-web',
    emptyOutDir: true,
    target: ['safari15', 'firefox115', 'chrome105'],
  },
})
