// Crepe's language picker stores the display name ("Python", "C#", "Common
// Lisp"), but fences conventionally carry a lowercase id (```python). Rewrite
// a language the user just picked to that id. Languages already in the file
// are never touched: only attribute changes made by this transaction are.

import { languages } from '@codemirror/language-data'
import { AttrStep } from '@milkdown/kit/prose/transform'
import { Plugin, PluginKey } from '@milkdown/kit/prose/state'
import { $prose } from '@milkdown/kit/utils'

const FENCE_ID = /^[a-z0-9][a-z0-9+.-]*$/

/** Display name → fence id: the lowercase name when it is a plain token
 *  (python, c++, objective-c), else the first plain alias (C# → csharp). */
const fenceIds = new Map(
  languages.map((l) => {
    const candidates = [l.name.toLowerCase(), ...l.alias, ...l.extensions]
    return [l.name, candidates.find((c) => FENCE_ID.test(c)) ?? l.name.toLowerCase().replace(/\s+/g, '-')]
  })
)

export function fenceId(language: string): string {
  return fenceIds.get(language) ?? language
}

export const codeLanguageIds = $prose(
  () =>
    new Plugin({
      key: new PluginKey('folio-code-language'),
      appendTransaction(transactions, _old, state) {
        const fixes: number[] = []
        transactions.forEach((tr, i) => {
          tr.steps.forEach((step, j) => {
            if (!(step instanceof AttrStep) || step.attr !== 'language') return
            // Map the position through everything that happened afterwards.
            const here = tr.mapping.slice(j + 1).mapResult(step.pos)
            if (here.deleted) return
            fixes.push(transactions.slice(i + 1).reduce((pos, later) => later.mapping.map(pos), here.pos))
          })
        })
        if (!fixes.length) return null
        const tr = state.tr
        for (const pos of fixes) {
          const node = state.doc.nodeAt(pos)
          const language = node?.attrs.language
          if (node?.type.name !== 'code_block' || typeof language !== 'string') continue
          const id = fenceId(language)
          if (id !== language) tr.setNodeAttribute(pos, 'language', id)
        }
        return tr.docChanged ? tr : null
      },
    })
)
