// Callouts, stored as GitHub alerts:
//
//   > [!NOTE]
//   > Useful information.
//
// On parse, a blockquote whose first line is a callout marker becomes a
// `callout` mdast node (and a `callout` editor node). On serialize, the marker
// line is written raw by a dedicated handler, so it is never escaped to
// `\[!NOTE]`. The marker line is kept exactly as written: its case
// (`[!note]`), and Obsidian's fold sign and title (`[!info]- Read me`).

import type { Blockquote, Nodes, Parent, PhrasingContent, Root } from 'mdast'
import type { Handle, Info, State } from 'mdast-util-to-markdown'
import { $nodeSchema, $remark } from '@milkdown/kit/utils'

/** The five GitHub alert types: the ones Marq offers and styles. */
export const CALLOUT_KINDS = ['note', 'tip', 'important', 'warning', 'caution'] as const
export type CalloutKind = (typeof CALLOUT_KINDS)[number]

/** `[!TYPE]`, an optional fold sign, an optional title — the whole first line. */
const MARKER = /^\[!([A-Za-z][\w-]*)\]([+-]?)(?:[ \t]+(\S.*?))?[ \t]*$/

export interface CalloutAttrs {
  /** The type as written, e.g. `NOTE`, `note` or `info`. */
  type: string
  fold: '' | '+' | '-'
  /** Raw Markdown of the title, or ''. */
  title: string
}

export interface CalloutMdast extends Parent {
  type: 'callout'
  callout: CalloutAttrs
  children: Blockquote['children']
}

declare module 'mdast' {
  interface RootContentMap {
    callout: CalloutMdast
  }
}

// Obsidian's other types, styled as the nearest GitHub kind.
const ALIASES: Record<string, CalloutKind> = {
  info: 'note',
  todo: 'note',
  quote: 'note',
  cite: 'note',
  abstract: 'tip',
  summary: 'tip',
  tldr: 'tip',
  hint: 'tip',
  success: 'tip',
  check: 'tip',
  done: 'tip',
  example: 'important',
  question: 'warning',
  help: 'warning',
  faq: 'warning',
  attention: 'warning',
  failure: 'caution',
  fail: 'caution',
  missing: 'caution',
  danger: 'caution',
  error: 'caution',
  bug: 'caution',
}

/** The visual kind for a written type. */
export function calloutKind(type: string): CalloutKind {
  const t = type.toLowerCase()
  return (CALLOUT_KINDS as readonly string[]).includes(t) ? (t as CalloutKind) : (ALIASES[t] ?? 'note')
}

/** Write `kind` in the case style of `previous` (GitHub's default: upper case). */
export function writeCalloutType(kind: CalloutKind, previous?: string): string {
  return previous && previous === previous.toLowerCase() ? kind : kind.toUpperCase()
}

/** Remove the paragraph's first line (everything up to the first line break). */
function dropFirstLine(children: PhrasingContent[]): void {
  while (children.length) {
    const child = children[0]!
    if (child.type === 'break') {
      children.shift()
      return
    }
    if (child.type === 'text' && child.value.includes('\n')) {
      child.value = child.value.slice(child.value.indexOf('\n') + 1)
      if (child.value === '') children.shift()
      return
    }
    children.shift()
  }
}

function toCallout(node: Blockquote, source: string): void {
  const first = node.children[0]
  if (first?.type !== 'paragraph') return
  const start = first.position?.start.offset
  if (start === undefined) return
  const eol = source.indexOf('\n', start)
  // Raw source, so an escaped `\[!NOTE]` stays text.
  const match = MARKER.exec(source.slice(start, eol === -1 ? source.length : eol))
  if (!match) return

  dropFirstLine(first.children)
  if (first.children.length === 0) node.children.shift()
  const callout = node as unknown as CalloutMdast
  callout.type = 'callout'
  callout.callout = { type: match[1]!, fold: match[2] as CalloutAttrs['fold'], title: match[3] ?? '' }
}

function transform(parent: Parent, source: string) {
  for (const child of parent.children as Nodes[]) {
    if (child.type === 'blockquote') toCallout(child, source)
    if ('children' in child) transform(child as Parent, source)
  }
}

export function markerLine({ type, fold, title }: CalloutAttrs): string {
  return `[!${type}]${fold}${title ? ` ${title}` : ''}`
}

// Blocks that may start on the line right after the marker without becoming
// part of its paragraph (they interrupt a paragraph). Anything else (a thematic
// break would turn the marker into a setext heading) gets a blank line first.
function interruptsParagraph(node: Nodes | undefined): boolean {
  switch (node?.type) {
    case 'paragraph':
    case 'heading':
    case 'blockquote':
    case 'callout':
    case 'code': // always fenced when serialized
      return true
    case 'list':
      return !node.ordered || node.start == null || node.start === 1
    default:
      return false
  }
}

/** A callout holding one empty paragraph (written as a `<br />` placeholder). */
function isEmpty(node: CalloutMdast): boolean {
  if (node.children.length !== 1) return node.children.length === 0
  const only = node.children[0]!
  return (
    only.type === 'paragraph' &&
    only.children.every((c) => c.type === 'html' && /^<br\s*\/?>$/i.test(c.value.trim()))
  )
}

const quoteLine = (line: string, _row: number, blank: boolean) => '>' + (blank ? '' : ' ') + line

/** mdast-util-to-markdown's blockquote handler, with the marker line first. */
const handleCallout = ((node: CalloutMdast, _parent: unknown, state: State, info: Info) => {
  const exit = state.enter('blockquote')
  const tracker = state.createTracker(info)
  tracker.move('> ')
  tracker.shift(2)
  const marker = markerLine(node.callout)
  const body = isEmpty(node) ? '' : state.containerFlow(node, tracker.current())
  const value = state.indentLines(
    body === '' ? marker : `${marker}\n${interruptsParagraph(node.children[0] as Nodes) ? '' : '\n'}${body}`,
    quoteLine
  )
  exit()
  return value
}) as Handle

export const remarkCallout = $remark('marqCallout', () =>
  function (this: { data(): object }) {
    const data = this.data() as { toMarkdownExtensions?: unknown[] }
    ;(data.toMarkdownExtensions ??= []).push({ handlers: { callout: handleCallout } })
    return (tree: Root, file: { value?: unknown }) => {
      if (typeof file.value === 'string') transform(tree, file.value)
    }
  }
)

export const calloutSchema = $nodeSchema('callout', () => ({
  content: 'block+',
  group: 'block',
  defining: true,
  attrs: { type: { default: 'NOTE' }, fold: { default: '' }, title: { default: '' } },
  parseDOM: [
    {
      tag: 'div[data-callout]',
      getAttrs: (dom) => {
        const el = dom as HTMLElement
        return { type: el.dataset.callout || 'NOTE', fold: el.dataset.fold ?? '', title: el.dataset.title ?? '' }
      },
      contentElement: '.callout-body',
    },
  ],
  toDOM: (node) => [
    'div',
    {
      class: `callout callout-${calloutKind(node.attrs.type)}`,
      'data-callout': node.attrs.type,
      'data-fold': node.attrs.fold,
      'data-title': node.attrs.title,
    },
    ['div', { class: 'callout-body' }, 0],
  ],
  parseMarkdown: {
    match: (node) => node.type === 'callout',
    runner: (state, node, type) => {
      state
        .openNode(type, { ...(node as unknown as CalloutMdast).callout })
        .next(node.children)
        .closeNode()
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === 'callout',
    runner: (state, node) => {
      const { type, fold, title } = node.attrs as CalloutAttrs
      state.openNode('callout', undefined, { callout: { type, fold, title } }).next(node.content).closeNode()
    },
  },
}))

export const callout = [remarkCallout, calloutSchema].flat()
