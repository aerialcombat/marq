// One window = one document session: which file, its byte conventions, the
// mounted editor surface, and save/dirty state.

import { assetName, isImage } from '../core/assets'
import { type TextFile, decodeTextFile, encodeTextFile } from '../core/textFile'
import { createSourceEditor } from '../editor/source'
import type { DocumentEditor, EditorMode } from '../editor/types'
import { createWysiwygEditor } from '../editor/wysiwyg'
import type { Host } from '../platform/host'
import { baseName, resolveSource } from './paths'

export class DocumentSession {
  private path: string | null = null
  private file: TextFile = { bom: false, eol: '\n', frontmatter: '', body: '' }
  /** Body text as last loaded or saved. */
  private savedBody = ''
  /** Body text the current editor was created from. */
  private editorBase = ''
  private editor: DocumentEditor | null = null
  private mode: EditorMode = 'wysiwyg'
  private titleFrame = 0

  constructor(
    private readonly host: Host,
    private readonly root: HTMLElement
  ) {}

  get name(): string {
    return this.path ? baseName(this.path) : 'Untitled'
  }

  /** An untitled document nobody has typed into — safe to replace in place. */
  get isPristine(): boolean {
    return this.path === null && !this.isDirty() && this.currentBody() === ''
  }

  isDirty(): boolean {
    return this.editorBase !== this.savedBody || (this.editor?.isDirty() ?? false)
  }

  /** A new untitled document, optionally pre-filled (and so unsaved) with `markdown`. */
  async newDocument(markdown = ''): Promise<void> {
    this.path = null
    this.file = decodeTextFile(markdown)
    this.savedBody = ''
    await this.mount(this.file.body)
  }

  async open(path: string): Promise<void> {
    let raw: string
    try {
      raw = await this.host.readFile(path)
    } catch (e) {
      await this.host.showError(String(e))
      return
    }
    this.path = path
    this.file = decodeTextFile(raw)
    this.savedBody = this.file.body
    await this.mount(this.file.body)
    await this.host.setDocumentPath(path)
  }

  /** Returns true if the document ended up saved. */
  async save(): Promise<boolean> {
    if (!this.path) return this.saveAs()
    return this.writeTo(this.path)
  }

  async saveAs(): Promise<boolean> {
    const target = await this.host.pickSavePath(this.path ?? 'Untitled.md')
    if (!target) return false
    const ok = await this.writeTo(target)
    if (ok) {
      // Re-resolve relative images against the new folder.
      this.editor?.refreshImages()
      await this.host.setDocumentPath(target)
    }
    return ok
  }

  /** Save a pasted/dropped image into `assets/` next to the document; returns
   *  its relative src, or null if it was not saved (cancelled or failed). */
  async storeImage(file: File): Promise<string | null> {
    const { writeAsset } = this.host
    if (!writeAsset || !isImage(file)) return null
    const docPath = await this.pathForAssets()
    if (!docPath) return null
    try {
      return await writeAsset(docPath, assetName(file, new Date()), new Uint8Array(await file.arrayBuffer()))
    } catch (e) {
      await this.host.showError(String(e))
      return null
    }
  }

  /** Image files dropped from the file manager: copy into `assets/` and insert at the drop point. */
  async dropFiles(paths: readonly string[], at: { x: number; y: number }): Promise<void> {
    const { copyAsset } = this.host
    const images = paths.filter((p) => isImage({ name: baseName(p) }))
    if (!copyAsset || !images.length) return
    const docPath = await this.pathForAssets()
    if (!docPath) return
    const srcs: string[] = []
    for (const source of images) {
      try {
        srcs.push(await copyAsset(docPath, assetName({ name: baseName(source) }, new Date()), source))
      } catch (e) {
        await this.host.showError(String(e))
      }
    }
    this.editor?.insertImages(srcs, at)
  }

  /** Images live next to the document, so an untitled one must be saved first. */
  private async pathForAssets(): Promise<string | null> {
    if (this.path) return this.path
    const go = await this.host.confirm?.(
      'Save this document first? Images are stored in an “assets” folder next to it.',
      'Save…'
    )
    return go && (await this.saveAs()) ? this.path : null
  }

  async toggleSourceMode(): Promise<void> {
    this.mode = this.mode === 'wysiwyg' ? 'source' : 'wysiwyg'
    await this.mount(this.currentBody())
  }

  runEditorCommand(id: string): boolean {
    return this.editor?.runCommand(id) ?? false
  }

  /** Ask about unsaved changes. Returns true if it is OK to discard the session. */
  async confirmClose(): Promise<boolean> {
    if (!this.isDirty()) return true
    const choice = await this.host.askUnsaved(this.name)
    if (choice === 'cancel') return false
    if (choice === 'discard') return true
    return this.save()
  }

  private currentBody(): string {
    return this.editor?.getMarkdown() ?? this.savedBody
  }

  private async writeTo(path: string): Promise<boolean> {
    const body = this.currentBody()
    try {
      await this.host.writeFile(path, encodeTextFile({ ...this.file, body }))
    } catch (e) {
      await this.host.showError(String(e))
      return false
    }
    this.path = path
    this.savedBody = body
    this.editorBase = body
    this.editor?.markSaved(body)
    this.updateTitle()
    return true
  }

  private async mount(body: string): Promise<void> {
    this.editor?.destroy()
    this.root.replaceChildren()
    this.editorBase = body
    const onChange = () => this.scheduleTitle()
    const surface = document.createElement('div')
    surface.className = `editor-surface editor-${this.mode}`
    this.root.append(surface)
    this.editor =
      this.mode === 'wysiwyg'
        ? await createWysiwygEditor({
            root: surface,
            markdown: body,
            onChange,
            resolveImage: (src) => this.resolveImage(src),
            storeImage: this.host.writeAsset ? (file) => this.storeImage(file) : undefined,
          })
        : createSourceEditor({ root: surface, markdown: body, onChange })
    this.updateTitle()
    this.editor.focus()
  }

  private resolveImage(src: string): string {
    const resolved = resolveSource(this.path, src)
    return resolved.kind === 'file' ? this.host.fileUrl(resolved.path) : resolved.url
  }

  private scheduleTitle() {
    cancelAnimationFrame(this.titleFrame)
    this.titleFrame = requestAnimationFrame(() => this.updateTitle())
  }

  private updateTitle() {
    const dirty = this.isDirty()
    document.documentElement.dataset.dirty = String(dirty)
    void this.host.setTitle(`${dirty ? '• ' : ''}${this.name}${this.mode === 'source' ? ' — Source' : ''}`)
  }
}
