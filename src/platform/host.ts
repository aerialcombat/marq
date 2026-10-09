// The only module that talks to Tauri. Everything else depends on `Host`.

import { convertFileSrc, invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { message, save } from '@tauri-apps/plugin-dialog'

export interface Host {
  /** Signal the window is ready; returns a path the window should open, if any. */
  windowReady(): Promise<string | null>
  readFile(path: string): Promise<string>
  writeFile(path: string, contents: string): Promise<void>
  /** Tell the backend which file this window shows (also updates Open Recent). */
  setDocumentPath(path: string): Promise<void>
  openInNewWindow(path: string | null): Promise<void>
  pickSavePath(suggestedName: string): Promise<string | null>
  /** 'save' | 'discard' | 'cancel' for a document with unsaved changes. */
  askUnsaved(name: string): Promise<'save' | 'discard' | 'cancel'>
  showError(text: string): Promise<void>
  setTitle(title: string): Promise<void>
  setZoom(factor: number): Promise<void>
  close(): Promise<void>
  /** Called before the window closes; return false to keep it open. */
  onCloseRequested(handler: () => Promise<boolean>): void
  onMenu(handler: (id: string) => void): void
  onOpenPath(handler: (path: string) => void): void
  /** URL the webview can load for a local file path. */
  fileUrl(path: string): string

  // Image assets. Optional: hosts that cannot write files (a read-only viewer)
  // leave them out, and pasting or dropping images is then unavailable.

  /** Save image bytes as `assets/<name>` next to the document (a `-2`… suffix
   *  is added if taken). Returns the path written, relative to the document. */
  writeAsset?(docPath: string, name: string, bytes: Uint8Array): Promise<string>
  /** Copy a local file into the document's `assets/` folder; see `writeAsset`. */
  copyAsset?(docPath: string, name: string, source: string): Promise<string>
  /** OK/Cancel question; resolves true for OK. */
  confirm?(text: string, okLabel: string): Promise<boolean>
  /** Files dropped on the window from the file manager, at a point in CSS pixels. */
  onFileDrop?(handler: (paths: string[], point: { x: number; y: number }) => void): void
}

export const tauriHost: Host = {
  windowReady: () => invoke<string | null>('window_ready'),
  readFile: (path) => invoke<string>('read_text_file', { path }),
  writeFile: (path, contents) => invoke('write_text_file', { path, contents }),
  setDocumentPath: (path) => invoke('set_document_path', { path }),
  openInNewWindow: (path) => invoke('open_in_new_window', { path }),
  pickSavePath: (suggestedName) =>
    save({ defaultPath: suggestedName, filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }] }),
  async askUnsaved(name) {
    const labels = { yes: 'Save', no: 'Don’t Save', cancel: 'Cancel' }
    const choice = await message(`Do you want to save the changes you made to “${name}”?`, {
      title: 'Unsaved changes',
      kind: 'warning',
      buttons: labels,
    })
    return choice === labels.yes || choice === 'Yes' ? 'save' : choice === labels.no || choice === 'No' ? 'discard' : 'cancel'
  },
  showError: (text) => message(text, { title: 'Marq', kind: 'error' }).then(() => undefined),
  setTitle: (title) => getCurrentWindow().setTitle(title),
  setZoom: (factor) => getCurrentWebview().setZoom(factor),
  close: () => getCurrentWindow().close(),
  onCloseRequested(handler) {
    void getCurrentWindow().onCloseRequested(async (event) => {
      if (!(await handler())) {
        event.preventDefault()
        await invoke('cancel_quit')
      }
    })
  },
  onMenu(handler) {
    void listen<string>('menu', (e) => handler(e.payload))
  },
  onOpenPath(handler) {
    void listen<string>('open-path', (e) => handler(e.payload))
  },
  fileUrl: (path) => convertFileSrc(path),
  writeAsset: (docPath, name, bytes) =>
    invoke<string>('write_asset', bytes, {
      headers: { 'marq-doc': encodeURIComponent(docPath), 'marq-name': encodeURIComponent(name) },
    }),
  copyAsset: (docPath, name, source) => invoke<string>('copy_asset', { docPath, name, source }),
  async confirm(text, okLabel) {
    const labels = { ok: okLabel, cancel: 'Cancel' }
    const choice = await message(text, { title: 'Marq', kind: 'info', buttons: labels })
    return choice === okLabel || choice === 'Ok'
  },
  onFileDrop(handler) {
    void getCurrentWebview().onDragDropEvent((e) => {
      if (e.payload.type !== 'drop') return
      const { x, y } = e.payload.position.toLogical(window.devicePixelRatio)
      handler(e.payload.paths, { x, y })
    })
  },
}
