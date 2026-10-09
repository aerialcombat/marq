import { defineConfig } from 'vite'

// Tauri expects a fixed dev port and serves the built files from dist/.
export default defineConfig({
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: {
    // WKWebView on macOS 11+ and WebView2 (Chromium) on Windows.
    target: ['safari14', 'chrome105'],
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
  },
})
