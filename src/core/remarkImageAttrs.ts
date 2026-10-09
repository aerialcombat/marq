// Milkdown's image node requires string `alt`/`title`, but mdast uses null for
// "absent". Without this, every image without a title is silently dropped from
// the editor (and an edit near it would delete it from the file).

import type { Nodes, Root } from 'mdast'
import { $remark } from '@milkdown/kit/utils'

function normalize(node: Nodes) {
  if (node.type === 'image') {
    node.alt ??= ''
    node.title ??= ''
  }
  if ('children' in node) for (const child of node.children) normalize(child)
}

export const remarkImageAttrs = $remark('folioImageAttrs', () => () => (tree: Root) => normalize(tree))
