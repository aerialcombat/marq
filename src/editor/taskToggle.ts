// Clicking a task item's checkbox (drawn by CSS in the item's gutter) toggles it.

import { Plugin, PluginKey } from '@milkdown/kit/prose/state'
import { $prose } from '@milkdown/kit/utils'

export const taskToggle = $prose(
  () =>
    new Plugin({
      key: new PluginKey('folio-task-toggle'),
      props: {
        handleDOMEvents: {
          mousedown(view, event) {
            const li = event.target
            if (!(li instanceof HTMLElement) || !li.matches('li[data-item-type="task"]')) return false
            // Only the gutter area left of the content holds the checkbox.
            const contentLeft = li.firstElementChild?.getBoundingClientRect().left ?? Infinity
            if (event.clientX >= contentLeft) return false
            const pos = view.posAtDOM(li, 0) - 1
            const node = view.state.doc.nodeAt(pos)
            if (!node || node.attrs.checked == null) return false
            view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: !node.attrs.checked }))
            event.preventDefault()
            return true
          },
        },
      },
    })
)
