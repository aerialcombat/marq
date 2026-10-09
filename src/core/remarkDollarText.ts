// `$` is far more often currency than math. Apply Pandoc's inline-math rule
// (also Typora's): the opening `$` must be followed by non-space, the closing
// `$` preceded by non-space and not followed by a digit. Anything else is text,
// so "costs $5 and $10" stays prose.

import type { Nodes, Parent, Root } from 'mdast'
import type {} from 'mdast-util-math'
import { $remark } from '@milkdown/kit/utils'

function isMath(node: Nodes, source: string): boolean {
  if (node.type !== 'inlineMath') return true
  const start = node.position?.start.offset
  const end = node.position?.end.offset
  if (start === undefined || end === undefined) return true
  const raw = source.slice(start, end)
  if (!raw.startsWith('$') || raw.startsWith('$$')) return true
  const inner = raw.slice(1, -1)
  return inner.length > 0 && !/^\s|\s$/.test(inner) && !/[0-9]/.test(source[end] ?? '')
}

function fix(parent: Parent, source: string) {
  parent.children = parent.children.flatMap((child): Nodes[] => {
    if (child.type === 'inlineMath' && !isMath(child, source)) {
      const raw = source.slice(child.position!.start.offset!, child.position!.end.offset!)
      return [{ type: 'text', value: raw }]
    }
    if ('children' in child) fix(child, source)
    return [child]
  }) as Parent['children']
}

export const remarkDollarText = $remark(
  'folioDollarText',
  () => () => (tree: Root, file: { value?: unknown }) => {
    if (typeof file.value === 'string') fix(tree, file.value)
  }
)
