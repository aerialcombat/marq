// Pasting or dropping image files: Milkdown's upload plugin shows a
// placeholder at the insertion point while `store` saves each image (into the
// document's assets folder) and yields its relative path; the image node is
// then inserted as `![](assets/…)`. Where images are stored is up to `store`.

import type { MilkdownPlugin } from '@milkdown/kit/ctx'
import type { Node } from '@milkdown/kit/prose/model'
import { Plugin, PluginKey } from '@milkdown/kit/prose/state'
import { Decoration } from '@milkdown/kit/prose/view'
import { upload, uploadConfig } from '@milkdown/kit/plugin/upload'
import { $prose } from '@milkdown/kit/utils'
import { isImage } from '../core/assets'

/** Save an image; resolves to its Markdown src, or null if it was not saved. Never rejects. */
export type ImageStore = (file: File) => Promise<string | null>

/**
 * The upload plugin takes over any paste that carries files, images or not.
 * When none is an image (e.g. a PDF copied in the file manager), paste the
 * clipboard's text instead, as a normal paste would.
 */
const pasteNonImagesAsText = $prose(
  () =>
    new Plugin({
      key: new PluginKey('marq-paste-non-images'),
      props: {
        handlePaste(view, event) {
          const data = event.clipboardData
          const files = Array.from(data?.files ?? [])
          if (!data || files.length === 0 || files.some(isImage)) return false
          const html = data.getData('text/html')
          const text = data.getData('text/plain')
          if (html) view.pasteHTML(html)
          else if (text) view.pasteText(text)
          return true
        },
      },
    })
)

export const imageUpload = (store: ImageStore): MilkdownPlugin[] => [
  // Must precede the upload plugin, whose paste handler would claim the event.
  pasteNonImagesAsText,
  ...upload,
  (ctx) => () => {
    ctx.update(uploadConfig.key, (prev) => ({
      ...prev,
      async uploader(files, schema) {
        const nodes: Node[] = []
        for (const file of Array.from(files)) {
          if (!isImage(file)) continue
          const src = await store(file).catch(() => null)
          const node = src ? schema.nodes.image?.createAndFill({ src, alt: '', title: '' }) : null
          if (node) nodes.push(node)
        }
        return nodes
      },
      uploadWidgetFactory(pos, spec) {
        const placeholder = document.createElement('span')
        placeholder.className = 'image-saving'
        placeholder.setAttribute('role', 'status')
        placeholder.textContent = 'Saving image…'
        return Decoration.widget(pos, placeholder, spec)
      },
    }))
  },
]
