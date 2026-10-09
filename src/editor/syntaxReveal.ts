// Typora-style syntax reveal: when the cursor touches formatted text, show its
// Markdown delimiters (`**`, `` ` ``, `[…](url)`), and show a heading's `#`
// marker in the gutter. Display-only decorations; the document is untouched.

import type { Mark, Node } from '@milkdown/kit/prose/model'
import { type EditorState, Plugin, PluginKey } from '@milkdown/kit/prose/state'
import { Decoration, DecorationSet } from '@milkdown/kit/prose/view'
import { $prose } from '@milkdown/kit/utils'

const delimiters: Record<string, (mark: Mark) => [string, string]> = {
  strong: (m) => {
    const d = String(m.attrs.marker || '*').repeat(2)
    return [d, d]
  },
  emphasis: (m) => {
    const d = String(m.attrs.marker || '*')
    return [d, d]
  },
  inlineCode: () => ['`', '`'],
  strike_through: () => ['~~', '~~'],
  link: (m) => ['[', `](${m.attrs.href}${m.attrs.title ? ` "${m.attrs.title}"` : ''})`],
}

function syntaxWidget(text: string, className: string) {
  return () => {
    const span = document.createElement('span')
    span.className = className
    span.textContent = text
    span.setAttribute('aria-hidden', 'true')
    return span
  }
}

/** Offsets [from, to) within `parent` of the contiguous run carrying `mark` around `offset`. */
function markRun(parent: Node, offset: number, mark: Mark): [number, number] | null {
  let from = -1
  let to = -1
  let pos = 0
  for (let i = 0; i < parent.childCount; i++) {
    const child = parent.child(i)
    const end = pos + child.nodeSize
    if (mark.isInSet(child.marks)) {
      if (from === -1) from = pos
      to = end
    } else if (from !== -1) {
      if (offset >= from && offset <= to) return [from, to]
      from = -1
    }
    pos = end
  }
  return from !== -1 && offset >= from && offset <= to ? [from, to] : null
}

function decorations(state: EditorState): DecorationSet {
  const { $head } = state.selection
  const parent = $head.parent
  if (!parent.isTextblock || parent.type.spec.code) return DecorationSet.empty
  const start = $head.start()
  const decos: Decoration[] = []

  if (parent.type.name === 'heading') {
    const level = Number(parent.attrs.level)
    decos.push(
      Decoration.widget(start, syntaxWidget('#'.repeat(level), 'md-syntax md-syntax-heading'), {
        side: -1,
        key: `h${level}`,
        ignoreSelection: true,
      })
    )
  }

  const offset = $head.parentOffset
  const seen = new Set<Mark>()
  for (const mark of [...($head.nodeBefore?.marks ?? []), ...($head.nodeAfter?.marks ?? [])]) {
    const describe = delimiters[mark.type.name]
    if (!describe || [...seen].some((m) => m.eq(mark))) continue
    seen.add(mark)
    const run = markRun(parent, offset, mark)
    if (!run) continue
    const [open, close] = describe(mark)
    const cls = `md-syntax md-syntax-${mark.type.name}`
    decos.push(
      Decoration.widget(start + run[0], syntaxWidget(open, cls), { side: -1, key: `${cls}o${run[0]}${open}` }),
      Decoration.widget(start + run[1], syntaxWidget(close, cls), { side: 1, key: `${cls}c${run[1]}${close}` })
    )
  }
  return DecorationSet.create(state.doc, decos)
}

export const syntaxReveal = $prose(
  () =>
    new Plugin({
      key: new PluginKey('folio-syntax-reveal'),
      props: { decorations },
    })
)
