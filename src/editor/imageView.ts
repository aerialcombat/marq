// Renders images with sources resolved against the document's folder, so
// relative paths like `./img.png` display. The stored src is never rewritten.

import { imageSchema } from '@milkdown/kit/preset/commonmark'
import { $view } from '@milkdown/kit/utils'

export type ImageResolver = (src: string) => string

export const imageView = (resolve: ImageResolver) =>
  $view(imageSchema.node, () => (initial) => {
    const img = document.createElement('img')
    const render = (attrs: Record<string, unknown>) => {
      img.src = resolve(String(attrs.src ?? ''))
      img.alt = String(attrs.alt ?? '')
      if (attrs.title) img.title = String(attrs.title)
      else img.removeAttribute('title')
    }
    render(initial.attrs)
    return {
      dom: img,
      update(node) {
        if (node.type !== initial.type) return false
        render(node.attrs)
        return true
      },
    }
  })
