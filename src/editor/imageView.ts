// Renders images with sources resolved against the document's folder, so
// relative paths like `./img.png` display. The stored src is never rewritten.

import { imageSchema } from '@milkdown/kit/preset/commonmark'
import { $view } from '@milkdown/kit/utils'

export type ImageResolver = (src: string) => string

/** Live image views, so they can re-resolve when the document moves (Save As). */
export type ImageRefreshers = Set<() => void>

export const imageView = (resolve: ImageResolver, live: ImageRefreshers) =>
  $view(imageSchema.node, () => (initial) => {
    const img = document.createElement('img')
    let attrs = initial.attrs
    const render = () => {
      img.src = resolve(String(attrs.src ?? ''))
      img.alt = String(attrs.alt ?? '')
      if (attrs.title) img.title = String(attrs.title)
      else img.removeAttribute('title')
    }
    render()
    live.add(render)
    return {
      dom: img,
      update(node) {
        if (node.type !== initial.type) return false
        attrs = node.attrs
        render()
        return true
      },
      destroy: () => void live.delete(render),
    }
  })
