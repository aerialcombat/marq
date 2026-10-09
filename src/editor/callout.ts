// Callout editing: the box (icon + type picker + body), slash-menu items, and
// the Typora-style shortcut of typing `[!NOTE] ` at the start of a quote.
// Storage (GitHub alert syntax) lives in core/callout.ts.

import type { BlockEditFeatureConfig } from '@milkdown/crepe/feature/block-edit'
import { commandsCtx } from '@milkdown/kit/core'
import type { Node } from '@milkdown/kit/prose/model'
import { InputRule } from '@milkdown/kit/prose/inputrules'
import type { EditorView } from '@milkdown/kit/prose/view'
import {
  blockquoteSchema,
  clearTextInCurrentBlockCommand,
  wrapInBlockTypeCommand,
} from '@milkdown/kit/preset/commonmark'
import { $inputRule, $view } from '@milkdown/kit/utils'
import { CALLOUT_KINDS, type CalloutKind, calloutKind, calloutSchema, writeCalloutType } from '../core/callout'
import { icons } from './icons'

const LABELS: Record<CalloutKind, string> = {
  note: 'Note',
  tip: 'Tip',
  important: 'Important',
  warning: 'Warning',
  caution: 'Caution',
}
const QUOTE = '__quote'

type MenuBuilder = Parameters<NonNullable<BlockEditFeatureConfig['buildMenu']>>[0]

/** Slash-menu items: "Note callout", "Warning callout", … */
export function addCalloutMenu(builder: MenuBuilder): void {
  const group = builder.addGroup('callout', 'Callouts')
  for (const kind of CALLOUT_KINDS) {
    group.addItem(`callout-${kind}`, {
      label: `${LABELS[kind]} callout`,
      icon: icons.callout(kind),
      onRun: (ctx) => {
        const commands = ctx.get(commandsCtx)
        commands.call(clearTextInCurrentBlockCommand.key)
        commands.call(wrapInBlockTypeCommand.key, {
          nodeType: calloutSchema.type(ctx),
          attrs: { type: writeCalloutType(kind) },
        })
      },
    })
  }
}

/** Typing `[!NOTE] ` (or another alert type) as the first text of a quote turns it into a callout. */
export const calloutInputRule = $inputRule(
  (ctx) =>
    new InputRule(/^\[!(note|tip|important|warning|caution)\]\s$/i, (state, match, start, end) => {
      const $start = state.doc.resolve(start)
      const depth = $start.depth - 1
      if (depth < 0 || $start.parentOffset !== 0) return null
      const quote = $start.node(depth)
      if (quote.type !== blockquoteSchema.type(ctx) || $start.index(depth) !== 0) return null
      return state.tr
        .delete(start, end)
        .setNodeMarkup($start.before(depth), calloutSchema.type(ctx), { type: match[1]!.toUpperCase() })
    })
)

function changeType(view: EditorView, getPos: () => number | undefined, value: string) {
  const pos = getPos()
  const node = pos === undefined ? null : view.state.doc.nodeAt(pos)
  if (pos === undefined || !node) return
  const tr =
    value === QUOTE
      ? view.state.tr.setNodeMarkup(pos, view.state.schema.nodes.blockquote)
      : view.state.tr.setNodeMarkup(pos, undefined, {
          ...node.attrs,
          type: writeCalloutType(value as CalloutKind, node.attrs.type),
        })
  view.dispatch(tr)
  view.focus()
}

export const calloutView = $view(calloutSchema.node, () => (initial, view, getPos) => {
  const dom = document.createElement('div')
  const header = document.createElement('div')
  header.className = 'callout-header'
  header.contentEditable = 'false'
  const icon = document.createElement('span')
  icon.className = 'callout-icon'
  const picker = document.createElement('select')
  picker.className = 'callout-type'
  picker.setAttribute('aria-label', 'Callout type')
  const title = document.createElement('span')
  title.className = 'callout-title'
  const body = document.createElement('div')
  body.className = 'callout-body'
  header.append(icon, picker, title)
  dom.append(header, body)

  const option = (value: string, label: string) => {
    const o = document.createElement('option')
    o.value = value
    o.textContent = label
    return o
  }
  picker.addEventListener('change', () => changeType(view, getPos, picker.value))

  const render = (node: Node) => {
    const kind = calloutKind(node.attrs.type)
    dom.className = `callout callout-${kind}`
    dom.dataset.callout = node.attrs.type
    dom.setAttribute('role', 'note')
    dom.setAttribute('aria-label', node.attrs.title || LABELS[kind])
    icon.innerHTML = icons.callout(kind)
    // Types other than GitHub's five (Obsidian's `info`, …) stay selected as written.
    const known = (CALLOUT_KINDS as readonly string[]).includes(node.attrs.type.toLowerCase())
    picker.replaceChildren(
      ...(known ? [] : [option('', node.attrs.type)]),
      ...CALLOUT_KINDS.map((k) => option(k, LABELS[k])),
      option(QUOTE, 'Plain quote')
    )
    picker.value = known ? kind : ''
    title.textContent = node.attrs.title
    title.hidden = !node.attrs.title
  }
  render(initial)

  return {
    dom,
    contentDOM: body,
    update(node) {
      if (node.type !== initial.type) return false
      render(node)
      return true
    },
    stopEvent: (event) => header.contains(event.target as globalThis.Node),
    ignoreMutation: (mutation) => header.contains(mutation.target),
  }
})

export const calloutEditing = [calloutInputRule, calloutView].flat()
