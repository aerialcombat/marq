// Marq in a browser: the same document session and editor as the desktop
// app, with a web Host, a landing page and browser-native open/save.

import { SAMPLE } from './sample'
import '@milkdown/crepe/theme/common/style.css'
// The landing page's display face, bundled so the page makes no font requests.
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import '../ui/tokens.css'
import '../ui/app.css'
import '../ui/document.css'
import './web.css'

import { type ThemePreference, applyTheme, loadPreferences, savePreferences } from '../app/preferences'
import type { DocumentSession } from '../app/session'
import { createWebHost } from '../platform/webHost'
import { LoadError, fetchMarkdown, isMarkdownFile, nameFromUrl, readLocalFile, toRawUrl } from './load'
import { createView } from './view'

const THEMES: ThemePreference[] = ['system', 'light', 'dark']
const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

const prefs = loadPreferences()
applyTheme(prefs.theme)

const view = createView(document.getElementById('app')!, {
  open: () => void openPicked(),
  save: () => void (hasDocument && session?.save()),
  toggleSource: () => void toggleSource(),
  cycleTheme: () => setTheme(THEMES[(THEMES.indexOf(prefs.theme) + 1) % THEMES.length]!),
  openUrl: (url) => void openUrl(url, { push: true }),
  newDocument: () => void replaceDocument((s) => s.newDocument()),
  trySample: () => void replaceDocument((s) => s.newDocument(SAMPLE)),
})

const host = createWebHost({
  setTitle(title) {
    view.setTitle(title)
    document.title = `${title} · Marq`
  },
  showError: (text) => view.notify(text),
  askUnsaved: (name) => view.askUnsaved(name),
})

// The editor is most of the bundle; load it after the landing page shows.
let session: DocumentSession | null = null
let sessionLoad: Promise<DocumentSession> | null = null
const getSession = () =>
  (sessionLoad ??= import('../app/session').then(
    ({ DocumentSession }) => (session = new DocumentSession(host, view.editorRoot))
  ))

/** A document is mounted (and so `session` is set). */
let hasDocument = false
let sourceMode = false

view.setTheme(prefs.theme)
view.setSaveMode(host.canWriteFiles ? 'save' : 'download')
view.showLanding({ kind: 'empty' })

function setTheme(theme: ThemePreference) {
  prefs.theme = theme
  applyTheme(theme)
  savePreferences(prefs)
  view.setTheme(theme)
}

async function toggleSource() {
  if (!hasDocument || !session) return
  await session.toggleSourceMode()
  sourceMode = !sourceMode
  view.setSourceMode(sourceMode)
}

/** Swap in a new document once any unsaved changes are dealt with. */
async function replaceDocument(load: (session: DocumentSession) => Promise<void>): Promise<boolean> {
  const s = await getSession()
  if (hasDocument && !(await s.confirmClose())) return false
  view.showDocument()
  await load(s)
  hasDocument = true
  return true
}

function setUrlParam(url: string | null, push: boolean) {
  const next = new URL(location.href)
  if (url) next.searchParams.set('url', url)
  else next.searchParams.delete('url')
  if (next.href !== location.href) history[push ? 'pushState' : 'replaceState'](null, '', next)
}

async function openFile(file: File, handle?: FileSystemFileHandle) {
  if (!isMarkdownFile(file)) {
    view.notify(`“${file.name}” isn’t a Markdown or text file.`)
    return
  }
  const text = await readLocalFile(file)
  const opened = await replaceDocument((s) => s.open(host.register({ name: file.name, text, handle })))
  if (opened) setUrlParam(null, false)
}

async function openPicked() {
  try {
    const picked = await host.pickOpenFile()
    if (picked) await openFile(picked.file, picked.handle)
  } catch (e) {
    view.notify(`Couldn’t open the file: ${String(e)}`)
  }
}

async function openUrl(input: string, { push }: { push: boolean }) {
  if (hasDocument && session && !(await session.confirmClose())) return
  let what = input
  try {
    what = toRawUrl(input).host
  } catch {
    // Reported by fetchMarkdown below.
  }
  // With a document open, a failed load leaves it in place.
  const replacing = hasDocument
  if (replacing) view.notify(`Loading ${what}…`)
  else view.showLanding({ kind: 'loading', what })
  try {
    const [doc, s] = await Promise.all([fetchMarkdown(input), getSession()])
    setUrlParam(input, push)
    view.showDocument()
    await s.open(host.register({ name: nameFromUrl(doc.url), text: doc.text }, doc.url))
    hasDocument = true
  } catch (e) {
    const message = e instanceof LoadError ? e.message : `Couldn’t open that link: ${String(e)}`
    if (replacing) view.notify(message)
    else view.showLanding({ kind: 'error', message, retry: () => void openUrl(input, { push: false }) })
  }
}

// Keyboard: the desktop app's menu accelerators.
window.addEventListener(
  'keydown',
  (e) => {
    if (!(isMac ? e.metaKey : e.ctrlKey) || e.altKey) return
    const key = e.key.toLowerCase()
    let action: (() => unknown) | null = null
    if (key === 's') action = () => (hasDocument ? (e.shiftKey ? session?.saveAs() : session?.save()) : undefined)
    else if (key === 'o' && !e.shiftKey) action = openPicked
    else if (key === '/' && !e.shiftKey) action = toggleSource
    if (!action) return
    e.preventDefault()
    e.stopPropagation()
    void action()
  },
  { capture: true }
)

// Drag and drop: a dropped Markdown file opens; other drops (e.g. images onto
// the editor) are left to the editor, but never navigate away from the page.
const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false
let dragDepth = 0
window.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return
  dragDepth++
  if (!hasDocument) view.setDropTarget(true)
})
window.addEventListener('dragleave', (e) => {
  if (hasFiles(e) && --dragDepth <= 0) {
    dragDepth = 0
    view.setDropTarget(false)
  }
})
window.addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return
  e.preventDefault()
  if (e.dataTransfer && !hasDocument) e.dataTransfer.dropEffect = 'copy'
})
window.addEventListener(
  'drop',
  (e) => {
    dragDepth = 0
    view.setDropTarget(false)
    const items = [...(e.dataTransfer?.items ?? [])].filter((item) => item.kind === 'file')
    const index = items.findIndex((item) => {
      const file = item.getAsFile()
      return file !== null && isMarkdownFile(file)
    })
    if (index === -1) {
      if (!hasDocument && items.length > 0) {
        e.preventDefault()
        view.notify('Drop a Markdown (.md) or text file to open it.')
      }
      return
    }
    e.preventDefault()
    e.stopPropagation()
    const item = items[index]!
    const file = item.getAsFile()!
    // A writable handle (Chromium) must be requested while the drop is dispatching.
    const handle = (item as { getAsFileSystemHandle?(): Promise<FileSystemHandle | null> }).getAsFileSystemHandle?.()
    void (async () => {
      const resolved = await handle?.catch(() => null)
      await openFile(file, resolved?.kind === 'file' ? (resolved as FileSystemFileHandle) : undefined)
    })()
  },
  { capture: true }
)
window.addEventListener('drop', (e) => e.preventDefault())

// Paste on the landing page opens the text (or link) as a document.
document.addEventListener('paste', (e) => {
  if (hasDocument || (e.target instanceof HTMLInputElement && e.target.type !== 'file')) return
  const file = [...(e.clipboardData?.files ?? [])].find(isMarkdownFile)
  if (file) {
    e.preventDefault()
    void openFile(file)
    return
  }
  const text = e.clipboardData?.getData('text/plain') ?? ''
  if (!text.trim()) return
  e.preventDefault()
  if (/^https?:\/\/\S+$/.test(text.trim())) void openUrl(text.trim(), { push: true })
  else void replaceDocument((s) => s.newDocument(text))
})

// An image that cannot load (e.g. a local file's neighbour) shows its alt text.
view.editorRoot.addEventListener(
  'error',
  (e) => {
    const img = e.target
    if (!(img instanceof HTMLImageElement) || !img.hasAttribute('src')) return
    img.removeAttribute('src')
    img.classList.add('is-unresolved')
  },
  { capture: true }
)
view.editorRoot.addEventListener(
  'load',
  (e) => e.target instanceof HTMLImageElement && e.target.classList.remove('is-unresolved'),
  { capture: true }
)

window.addEventListener('beforeunload', (e) => {
  if (!hasDocument || !session?.isDirty()) return
  e.preventDefault()
  e.returnValue = ''
})

window.addEventListener('popstate', () => {
  const url = new URL(location.href).searchParams.get('url')
  if (url) void openUrl(url, { push: false })
})

const initialUrl = new URL(location.href).searchParams.get('url')
if (initialUrl) void openUrl(initialUrl, { push: false })
else if ('requestIdleCallback' in window) requestIdleCallback(() => void getSession())
else setTimeout(() => void getSession(), 500)
