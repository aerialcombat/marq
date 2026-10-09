// The source surface: CodeMirror over the raw Markdown text.

import { redo, undo } from '@codemirror/commands'
import { markdown } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import { EditorView, basicSetup } from 'codemirror'
import type { DocumentEditor, EditorCallbacks } from './types'

export interface SourceOptions extends EditorCallbacks {
  root: HTMLElement
  markdown: string
}

export function createSourceEditor(opts: SourceOptions): DocumentEditor {
  let saved = opts.markdown
  const view = new EditorView({
    parent: opts.root,
    doc: opts.markdown,
    extensions: [
      basicSetup,
      markdown({ codeLanguages: languages }),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ spellcheck: 'true', 'aria-label': 'Markdown source' }),
      EditorView.updateListener.of((u) => u.docChanged && opts.onChange()),
    ],
  })

  const commands: Record<string, () => boolean> = {
    'edit.undo': () => undo(view),
    'edit.redo': () => redo(view),
  }

  return {
    mode: 'source',
    getMarkdown: () => view.state.doc.toString(),
    isDirty: () => view.state.doc.toString() !== saved,
    markSaved: (text) => {
      saved = text
    },
    runCommand: (id) => commands[id]?.() ?? false,
    insertImages(srcs, at) {
      const pos = (at && view.posAtCoords(at)) ?? view.state.selection.main.head
      const text = srcs.map((src) => `![](${src})`).join('\n')
      view.dispatch({ changes: { from: pos, insert: text }, selection: { anchor: pos + text.length } })
    },
    refreshImages: () => {},
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  }
}
