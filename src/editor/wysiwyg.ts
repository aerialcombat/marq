// The WYSIWYG surface: Milkdown with Folio's plugins and command mapping.

import type { Ctx } from '@milkdown/kit/ctx'
import { redoCommand, undoCommand } from '@milkdown/kit/plugin/history'
import {
  createCodeBlockCommand,
  insertHrCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleLinkCommand,
  toggleStrongCommand,
  turnIntoTextCommand,
  wrapInBlockquoteCommand,
  wrapInBulletListCommand,
  wrapInHeadingCommand,
  wrapInOrderedListCommand,
} from '@milkdown/kit/preset/commonmark'
import { insertTableCommand, toggleStrikethroughCommand } from '@milkdown/kit/preset/gfm'
import { Plugin, PluginKey } from '@milkdown/kit/prose/state'
import { $prose, callCommand } from '@milkdown/kit/utils'
import { createMarkdownEditor } from '../core/markdownEditor'
import { type ImageResolver, imageView } from './imageView'
import { syntaxReveal } from './syntaxReveal'
import { taskToggle } from './taskToggle'
import type { DocumentEditor, EditorCallbacks } from './types'

type Action = (ctx: Ctx) => boolean

const commands: Record<string, Action> = {
  'edit.undo': callCommand(undoCommand.key),
  'edit.redo': callCommand(redoCommand.key),
  'mark.strong': callCommand(toggleStrongCommand.key),
  'mark.emphasis': callCommand(toggleEmphasisCommand.key),
  'mark.code': callCommand(toggleInlineCodeCommand.key),
  'mark.strike': callCommand(toggleStrikethroughCommand.key),
  'mark.link': callCommand(toggleLinkCommand.key, { href: '' }),
  'block.paragraph': callCommand(turnIntoTextCommand.key),
  'block.quote': callCommand(wrapInBlockquoteCommand.key),
  'block.codeBlock': callCommand(createCodeBlockCommand.key),
  'block.bulletList': callCommand(wrapInBulletListCommand.key),
  'block.orderedList': callCommand(wrapInOrderedListCommand.key),
  'block.rule': callCommand(insertHrCommand.key),
  'block.table': callCommand(insertTableCommand.key, { row: 3, col: 3 }),
}
for (let level = 1; level <= 6; level++) {
  commands[`block.heading${level}`] = callCommand(wrapInHeadingCommand.key, level)
}

export interface WysiwygOptions extends EditorCallbacks {
  root: HTMLElement
  markdown: string
  resolveImage: ImageResolver
}

export async function createWysiwygEditor(opts: WysiwygOptions): Promise<DocumentEditor> {
  const changeNotifier = $prose(
    () =>
      new Plugin({
        key: new PluginKey('folio-change'),
        view: () => ({
          update(view, prev) {
            if (!view.state.doc.eq(prev.doc)) opts.onChange()
          },
        }),
      })
  )

  const editor = await createMarkdownEditor({
    root: opts.root,
    markdown: opts.markdown,
    plugins: [syntaxReveal, taskToggle, imageView(opts.resolveImage), changeNotifier],
    attributes: { class: 'markdown-body', spellcheck: 'true' },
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
    focus: () => editor.view.focus(),
    destroy: () => void editor.destroy(),
  }
}
