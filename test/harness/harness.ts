// Browser test harness: runs the real frontend against Tauri's official IPC
// mocks, with an in-memory file system. Not part of the app bundle.
// Open http://localhost:1420/test/harness/?file=/docs/sample.md
// Add &platform=windows to behave like the Windows webview: asset URLs are
// http://asset.localhost/<path> and the save dialog returns a C:\ path.

import { clearMocks, mockConvertFileSrc, mockIPC, mockWindows } from '@tauri-apps/api/mocks'

const files = new Map<string, string>([
  [
    '/docs/sample.md',
    `Marq Harness
=============

A paragraph with *emphasis*, __strong__, \`code\` and a [link](https://example.com).

* star bullet
* second

- [ ] open task
- [x] done task

| a | b |
|---|---|
| 1 | 2 |

\`\`\`js
const x = 1
\`\`\`
`,
  ],
])

// Every test corpus file is also available at /corpus/<name>.
const corpus = import.meta.glob('../corpus/*.md', { query: '?raw', import: 'default', eager: true })
for (const [path, text] of Object.entries(corpus)) files.set(`/corpus/${path.split('/').pop()}`, text as string)

// A large synthetic document for performance and memory checks.
files.set('/big.md', Array.from({ length: 60 }, () => files.get('/corpus/kitchen-sink.md')).join('\n'))

// End-to-end tests seed the opened file through the URL (?file=<path>&seed=<text>)
// or, for large files, an init script that sets window.harnessSeed = { path: text }.
const params = new URLSearchParams(location.search)
const seed = params.get('seed')
if (seed !== null && params.get('file')) files.set(params.get('file')!, seed)
for (const [path, text] of Object.entries((window as { harnessSeed?: Record<string, string> }).harnessSeed ?? {})) {
  files.set(path, text)
}

const platform = params.get('platform') === 'windows' ? 'windows' : 'macos'

const log: { cmd: string; args: unknown }[] = []
const harness = {
  platform,
  /** What the mocked save dialog answers. */
  savePath: platform === 'windows' ? 'C:\\Users\\me\\Documents\\saved.md' : '/docs/saved.md',
  files,
  log,
  menu: (id: string) => emit('menu', id),
  emit: (event: string, payload: unknown) => emit(event, payload),
  dialogs: [] as unknown[],
  dialogAnswer: 'Cancel' as string,
}
Object.assign(window, { harness })

let emit: (event: string, payload: unknown) => void = () => {}

clearMocks()
mockWindows('doc-0')
mockConvertFileSrc(platform)
mockIPC(
  (cmd, args) => {
    log.push({ cmd, args })
    const a = args as Record<string, unknown>
    switch (cmd) {
      case 'window_ready':
        return params.get('file')
      case 'read_text_file': {
        const text = files.get(String(a.path))
        if (text === undefined) throw new Error(`Could not read ${a.path}`)
        return text
      }
      case 'write_text_file':
        files.set(String(a.path), String(a.contents))
        return null
      case 'plugin:dialog|message':
        harness.dialogs.push(a)
        return harness.dialogAnswer
      case 'plugin:dialog|save':
        return harness.savePath
      default:
        return null
    }
  },
  { shouldMockEvents: true }
)

// mockIPC's event mocking delivers events emitted through the event plugin.
const { emit: tauriEmit } = await import('@tauri-apps/api/event')
emit = (event, payload) => void tauriEmit(event, payload)

await import('../../src/main')
