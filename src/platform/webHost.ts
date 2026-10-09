// The `Host` for Marq running in a plain browser. Documents live in memory
// under a virtual path; nothing is ever sent to a server.
//
// Virtual paths: a document fetched from the web is keyed by its URL, so the
// session's relative-image resolution naturally yields absolute URLs. Local
// files are keyed `local-<n>/<name>`; their relative images cannot be resolved.

import type { Host } from './host'

interface SaveFilePickerOptions {
  suggestedName?: string
  types?: { description: string; accept: Record<string, string[]> }[]
}

interface OpenFilePickerOptions extends Omit<SaveFilePickerOptions, 'suggestedName'> {
  multiple?: boolean
}

/** File System Access API (Chromium only), feature-detected at call time. */
interface FileSystemAccessWindow {
  showOpenFilePicker?(options?: OpenFilePickerOptions): Promise<FileSystemFileHandle[]>
  showSaveFilePicker?(options?: SaveFilePickerOptions): Promise<FileSystemFileHandle>
}

const fsa = () => window as unknown as FileSystemAccessWindow

const MARKDOWN_TYPES = [{ description: 'Markdown', accept: { 'text/markdown': ['.md', '.markdown', '.mdown', '.txt'] } }]

export interface WebDocument {
  name: string
  text: string
  /** Where saves go when the browser supports writing files back. */
  handle?: FileSystemFileHandle
}

/** What the page shows on the host's behalf. */
export interface WebHostUi {
  setTitle(title: string): void
  showError(text: string): void
  askUnsaved(name: string): Promise<'save' | 'discard' | 'cancel'>
}

export interface WebHost extends Host {
  /** Make a document readable by the session; returns its virtual path. */
  register(doc: WebDocument, url?: string): string
  /** True when saves can write back to a file on disk (File System Access API). */
  readonly canWriteFiles: boolean
  /** Let the person pick a file to open, with a handle when the browser has one. */
  pickOpenFile(): Promise<{ file: File; handle?: FileSystemFileHandle } | null>
}

/** Thrown when the person dismisses a save picker; never reported as an error. */
class SaveCancelled extends Error {
  override toString() {
    return CANCELLED
  }
}
const CANCELLED = 'marq:save-cancelled'

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'
const isWebUrl = (path: string) => /^https?:\/\//i.test(path)

export function download(name: string, contents: string): void {
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.hidden = true
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function createWebHost(ui: WebHostUi): WebHost {
  const docs = new Map<string, WebDocument>()
  let counter = 0
  /** The document being opened or shown, for resolving root-relative images. */
  let current: string | null = null

  const register = (doc: WebDocument, url?: string): string => {
    const key = url ?? `local-${++counter}/${doc.name}`
    docs.set(key, doc)
    return key
  }

  const writeHandle = async (handle: FileSystemFileHandle, contents: string) => {
    const writable = await handle.createWritable()
    await writable.write(contents)
    await writable.close()
  }

  const pickSaveHandle = async (suggestedName: string): Promise<FileSystemFileHandle | null> => {
    try {
      return await fsa().showSaveFilePicker!({ suggestedName, types: MARKDOWN_TYPES })
    } catch (e) {
      if (isAbort(e)) return null
      throw e
    }
  }

  return {
    register,
    get canWriteFiles() {
      return typeof fsa().showSaveFilePicker === 'function'
    },
    async pickOpenFile() {
      const picker = fsa().showOpenFilePicker
      if (typeof picker !== 'function') return pickWithInput()
      try {
        const [handle] = await picker.call(window, { types: MARKDOWN_TYPES, multiple: false })
        return handle ? { file: await handle.getFile(), handle } : null
      } catch (e) {
        if (isAbort(e)) return null
        throw e
      }
    },

    windowReady: async () => null,
    async readFile(path) {
      const doc = docs.get(path)
      if (!doc) throw new Error(`Could not read ${path}`)
      current = path
      return doc.text
    },
    async writeFile(path, contents) {
      const doc = docs.get(path)
      if (!doc) throw new Error(`Could not save ${path}`)
      if (!doc.handle && this.canWriteFiles) {
        const handle = await pickSaveHandle(doc.name)
        if (!handle) throw new SaveCancelled()
        doc.handle = handle
      }
      if (doc.handle) await writeHandle(doc.handle, contents)
      else download(doc.name, contents)
      doc.text = contents
    },
    async setDocumentPath(path) {
      current = path
    },
    async openInNewWindow(path) {
      if (path && isWebUrl(path)) window.open(`?url=${encodeURIComponent(path)}`, '_blank', 'noopener')
    },
    async pickSavePath(suggested) {
      const name = suggested.split('/').pop() || 'Untitled.md'
      if (!this.canWriteFiles) return register({ name, text: '' })
      const handle = await pickSaveHandle(name)
      return handle ? register({ name: handle.name, text: '', handle }) : null
    },
    askUnsaved: (name) => ui.askUnsaved(name),
    async showError(text) {
      if (text !== CANCELLED) ui.showError(text)
    },
    async setTitle(title) {
      ui.setTitle(title)
    },
    // The browser owns page zoom.
    setZoom: async () => {},
    close: async () => {},
    // Leaving the page is guarded with `beforeunload` by the web entry.
    onCloseRequested: () => {},
    onMenu: () => {},
    onOpenPath: () => {},
    fileUrl(path) {
      if (isWebUrl(path)) return path
      // Root-relative image in a document fetched from the web.
      if (path.startsWith('/') && current && isWebUrl(current)) return new URL(path, current).href
      // A local file's neighbours are not readable from a web page.
      return ''
    },
  }
}

function pickWithInput(): Promise<{ file: File } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.md,.markdown,.mdown,.mkd,.txt,text/markdown,text/plain'
    input.hidden = true
    input.dataset.marqOpen = ''
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      input.remove()
      resolve(file ? { file } : null)
    })
    input.addEventListener('cancel', () => {
      input.remove()
      resolve(null)
    })
    document.body.append(input)
    input.click()
  })
}
