// Milkdown editor assembly shared by the app and the fidelity tests.

import { Crepe, type CrepeConfig } from '@milkdown/crepe'
import {
  editorViewCtx,
  editorViewOptionsCtx,
  parserCtx,
  remarkCtx,
  remarkStringifyOptionsCtx,
  schemaCtx,
  serializerCtx,
} from '@milkdown/kit/core'
import type { Ctx, MilkdownPlugin } from '@milkdown/kit/ctx'
import type { Node } from '@milkdown/kit/prose/model'
import type { EditorView } from '@milkdown/kit/prose/view'
import type { Root } from 'mdast'
import { callout } from './callout'
import { remarkDollarText } from './remarkDollarText'
import { remarkImageAttrs } from './remarkImageAttrs'
import { type Baseline, type MarkdownCodec, createBaseline, sameContent, serializePreserving } from './fidelity'
import { type MarkdownStyle, detectStyle } from './style'

export interface MarkdownEditorOptions {
  root: HTMLElement
  markdown: string
  plugins?: readonly (MilkdownPlugin | MilkdownPlugin[])[]
  attributes?: Record<string, string>
  /** UI configuration for Crepe features (placeholder text, image URL proxy, …). */
  featureConfigs?: CrepeConfig['featureConfigs']
}

// The Notion-style editing layer. These features define the schema, so the
// fidelity tests run against exactly this set.
const features: CrepeConfig['features'] = {
  [Crepe.Feature.TopBar]: false,
  [Crepe.Feature.AI]: false,
  // Crepe's image block stores its resize ratio in the alt text
  // (`![a](x.png)` → `![1.00](x.png)`), which would corrupt portable Markdown.
  [Crepe.Feature.ImageBlock]: false,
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
  const crepe = new Crepe({
    root: opts.root,
    defaultValue: opts.markdown,
    features,
    featureConfigs: opts.featureConfigs,
  })
  const editor = crepe.editor.config((ctx) => {
    ctx.update(remarkStringifyOptionsCtx, (prev) => ({ ...prev, ...style }))
    if (opts.attributes) {
      const attributes = opts.attributes
      ctx.update(editorViewOptionsCtx, (prev) => ({
        ...prev,
        attributes: { ...(typeof prev.attributes === 'object' ? prev.attributes : {}), ...attributes },
      }))
    }
  })
  for (const plugin of [remarkImageAttrs, remarkDollarText, callout, ...(opts.plugins ?? [])]) editor.use(plugin)
  await crepe.create()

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
      sameContent(view.state.doc, baselineDoc)
        ? baselineSource
        : serializePreserving(codec, view.state.doc, getBaseline()),
    isDirty: () => !sameContent(view.state.doc, baselineDoc),
    markSaved(markdown) {
      baselineSource = markdown
      baseline = null
      baselineDoc = view.state.doc
      scheduleBaseline()
    },
    destroy: () => crepe.destroy().then(() => undefined),
  }
}
