// The WYSIWYG surface: Milkdown with Marq's plugins and command mapping.

import type { CmdKey } from '@milkdown/kit/core'
import type { Ctx } from '@milkdown/kit/ctx'
import { redoCommand, undoCommand } from '@milkdown/kit/plugin/history'
import {
  createCodeBlockCommand,
  insertHrCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleStrongCommand,
  turnIntoTextCommand,
  wrapInBlockquoteCommand,
  wrapInBulletListCommand,
  wrapInHeadingCommand,
  wrapInOrderedListCommand,
} from '@milkdown/kit/preset/commonmark'
import { toggleLinkCommand } from '@milkdown/kit/component/link-tooltip'
import { insertTableCommand, toggleStrikethroughCommand } from '@milkdown/kit/preset/gfm'
import { Plugin, PluginKey } from '@milkdown/kit/prose/state'
import { $prose, callCommand } from '@milkdown/kit/utils'
import { syntaxHighlighting } from '@codemirror/language'
import { Crepe } from '@milkdown/crepe'
import { classHighlighter } from '@lezer/highlight'
import { createMarkdownEditor } from '../core/markdownEditor'
import { addCalloutMenu, calloutEditing } from './callout'
import { codeLanguageIds } from './codeLanguage'
import { addDiagramMenu, mermaidTheme, renderMermaidPreview } from './mermaid'
import { type ImageStore, imageUpload } from './imageUpload'
import { type ImageRefreshers, type ImageResolver, imageView } from './imageView'
import { syntaxReveal } from './syntaxReveal'
import type { DocumentEditor, EditorCallbacks } from './types'

type Action = (ctx: Ctx) => boolean

// A command's key is only assigned once its plugin has initialized in an
// editor, so resolve it when the command runs, not at import time.
const run =
  <T>(cmd: { key: CmdKey<T> }, payload?: T): Action =>
  (ctx) =>
    callCommand(cmd.key, payload)(ctx)

const commands: Record<string, Action> = {
  'edit.undo': run(undoCommand),
  'edit.redo': run(redoCommand),
  'mark.strong': run(toggleStrongCommand),
  'mark.emphasis': run(toggleEmphasisCommand),
  'mark.code': run(toggleInlineCodeCommand),
  'mark.strike': run(toggleStrikethroughCommand),
  // Crepe's link command: adds the link and opens its URL editor (or removes it).
  'mark.link': run(toggleLinkCommand),
  'block.paragraph': run(turnIntoTextCommand),
  'block.quote': run(wrapInBlockquoteCommand),
  'block.codeBlock': run(createCodeBlockCommand),
  'block.bulletList': run(wrapInBulletListCommand),
  'block.orderedList': run(wrapInOrderedListCommand),
  'block.rule': run(insertHrCommand),
  'block.table': run(insertTableCommand, { row: 3, col: 3 }),
}
for (let level = 1; level <= 6; level++) {
  commands[`block.heading${level}`] = run(wrapInHeadingCommand, level)
}

export interface WysiwygOptions extends EditorCallbacks {
  root: HTMLElement
  markdown: string
  resolveImage: ImageResolver
  /** Saves pasted/dropped image files; absent when images cannot be stored. */
  storeImage?: ImageStore
}

export async function createWysiwygEditor(opts: WysiwygOptions): Promise<DocumentEditor> {
  const changeNotifier = $prose(
    () =>
      new Plugin({
        key: new PluginKey('marq-change'),
        view: () => ({
          update(view, prev) {
            if (!view.state.doc.eq(prev.doc)) opts.onChange()
          },
        }),
      })
  )

  const liveImages: ImageRefreshers = new Set()
  const editor = await createMarkdownEditor({
    root: opts.root,
    markdown: opts.markdown,
    plugins: [
      syntaxReveal,
      imageView(opts.resolveImage, liveImages),
      ...(opts.storeImage ? [imageUpload(opts.storeImage)] : []),
      codeLanguageIds,
      calloutEditing,
      mermaidTheme,
      changeNotifier,
    ],
    attributes: { class: 'markdown-body', spellcheck: 'true' },
    featureConfigs: {
      [Crepe.Feature.Placeholder]: { text: 'Type / for commands', mode: 'block' },
      [Crepe.Feature.BlockEdit]: {
        buildMenu: (builder) => {
          addDiagramMenu(builder)
          addCalloutMenu(builder)
        },
      },
      // Token-driven highlighting (see document.css) instead of Crepe's One Dark.
      [Crepe.Feature.CodeMirror]: {
        theme: syntaxHighlighting(classHighlighter),
        renderPreview: renderMermaidPreview,
        previewLoading: 'Rendering diagram…',
      },
    },
  })

  const toggleTask = (): boolean => {
    const { state } = editor.view
    const { $from } = state.selection
    for (let d = $from.depth; d > 0; d--) {
      const node = $from.node(d)
      if (node.type.name === 'list_item') {
        const checked = node.attrs.checked == null ? false : null
        editor.view.dispatch(state.tr.setNodeMarkup($from.before(d), undefined, { ...node.attrs, checked }))
        return true
      }
    }
    return editor.action(commands['block.bulletList']!) && toggleTask()
  }

  return {
    mode: 'wysiwyg',
    getMarkdown: () => editor.getMarkdown(),
    isDirty: () => editor.isDirty(),
    markSaved: (markdown) => editor.markSaved(markdown),
    runCommand(id) {
      if (id === 'block.taskList') return toggleTask()
      const action = commands[id]
      if (!action) return false
      const done = editor.action(action)
      editor.view.focus()
      return done
    },
    insertImages(srcs, at) {
      const { view } = editor
      const image = view.state.schema.nodes.image
      if (!image || !srcs.length) return
      const pos = (at && view.posAtCoords({ left: at.x, top: at.y })?.pos) ?? view.state.selection.from
      const nodes = srcs.map((src) => image.create({ src, alt: '', title: '' }))
      view.dispatch(view.state.tr.replaceWith(pos, pos, nodes).scrollIntoView())
      view.focus()
    },
    refreshImages: () => liveImages.forEach((render) => render()),
    focus: () => editor.view.focus(),
    destroy: () => void editor.destroy(),
  }
}
