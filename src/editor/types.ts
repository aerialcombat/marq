// The contract both editing surfaces (WYSIWYG and source) satisfy, so the app
// layer never depends on which one is mounted.

export type EditorMode = 'wysiwyg' | 'source'

export interface DocumentEditor {
  readonly mode: EditorMode
  /** Current document text (LF line endings, no front matter). */
  getMarkdown(): string
  /** True if the text differs from the text the editor was created with or last marked saved. */
  isDirty(): boolean
  markSaved(markdown: string): void
  /** Run an editor command by id; returns false if this surface does not support it. */
  runCommand(id: string): boolean
  /** Insert images (relative srcs) at a window point (CSS px), or at the selection. */
  insertImages(srcs: readonly string[], at?: { x: number; y: number }): void
  /** Re-resolve image sources, e.g. after the document moved folders. */
  refreshImages(): void
  focus(): void
  destroy(): void
}

export interface EditorCallbacks {
  onChange(): void
}
