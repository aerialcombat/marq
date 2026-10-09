// Milkdown editor assembly shared by the app and the fidelity tests.

import {
  Editor,
  defaultValueCtx,
  editorViewCtx,
  editorViewOptionsCtx,
  parserCtx,
  remarkCtx,
  remarkStringifyOptionsCtx,
  rootCtx,
  schemaCtx,
  serializerCtx,
} from '@milkdown/kit/core'
import type { Ctx, MilkdownPlugin } from '@milkdown/kit/ctx'
import { clipboard } from '@milkdown/kit/plugin/clipboard'
import { history } from '@milkdown/kit/plugin/history'
import { commonmark } from '@milkdown/kit/preset/commonmark'
import { gfm } from '@milkdown/kit/preset/gfm'
import type { Node } from '@milkdown/kit/prose/model'
import type { EditorView } from '@milkdown/kit/prose/view'
import type { Root } from 'mdast'
import { type Baseline, type MarkdownCodec, createBaseline, serializePreserving } from './fidelity'
import { type MarkdownStyle, detectStyle } from './style'

export interface MarkdownEditorOptions {
  root: HTMLElement
  markdown: string
  plugins?: readonly (MilkdownPlugin | MilkdownPlugin[])[]
  attributes?: Record<string, string>
}

export interface MarkdownEditor {
  readonly view: EditorView
  readonly codec: MarkdownCodec
  /** Run `fn` with the editor context (commands, slices). */
  action<T>(fn: (ctx: Ctx) => T): T
  /** Serialize, preserving unchanged source text. */
  getMarkdown(): string
  /** True when the document differs from the last baseline. */
  isDirty(): boolean
  /** Make `markdown` (normally just-saved text) the new baseline. */
  markSaved(markdown: string): void
  destroy(): Promise<void>
}

export async function createMarkdownEditor(opts: MarkdownEditorOptions): Promise<MarkdownEditor> {
  const style: MarkdownStyle = detectStyle(opts.markdown)
  let editor = Editor.make().config((ctx) => {
    ctx.set(rootCtx, opts.root)
    ctx.set(defaultValueCtx, opts.markdown)
    ctx.update(remarkStringifyOptionsCtx, (prev) => ({ ...prev, ...style }))
    if (opts.attributes) {
      const attributes = opts.attributes
      ctx.update(editorViewOptionsCtx, (prev) => ({ ...prev, attributes }))
    }
  })
  for (const plugin of [commonmark, gfm, history, clipboard, ...(opts.plugins ?? [])]) {
    editor = editor.use(plugin)
  }
  await editor.create()

  const codec = editor.action((ctx): MarkdownCodec => {
    const parser = ctx.get(parserCtx)
    const serializer = ctx.get(serializerCtx)
    const remark = ctx.get(remarkCtx)
    const schema = ctx.get(schemaCtx)
    return {
      parse: (md) => parser(md),
      serialize: (doc) => serializer(doc),
      // Raw parse only: transforms (e.g. inlining references) would drop source nodes.
      parseMdast: (md) => remark.parse(md) as Root,
      makeDoc: (children) => schema.topNodeType.create(null, children as Node[]),
    }
  })
  const view = editor.action((ctx) => ctx.get(editorViewCtx))

  // Indexing the source is linear but not free on large files, so it is built
  // lazily — in idle time after load, or on first save, whichever comes first.
  let baselineSource = opts.markdown
  let baseline: Baseline | null = null
  let baselineDoc: Node = view.state.doc
  const getBaseline = () => (baseline ??= createBaseline(codec, baselineSource))
  const scheduleBaseline = () => {
    const source = baselineSource
    globalThis.requestIdleCallback?.(() => source === baselineSource && getBaseline())
  }
  scheduleBaseline()

  return {
    view,
    codec,
    action: (fn) => editor.action(fn),
    getMarkdown: () =>
      view.state.doc.eq(baselineDoc)
        ? baselineSource
        : serializePreserving(codec, view.state.doc, getBaseline()),
    isDirty: () => !view.state.doc.eq(baselineDoc),
    markSaved(markdown) {
      baselineSource = markdown
      baseline = null
      baselineDoc = view.state.doc
      scheduleBaseline()
    },
    destroy: () => editor.destroy().then(() => undefined),
  }
}
