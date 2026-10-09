// Mermaid diagrams: ```mermaid code blocks render a diagram below their source
// (Crepe's code-block preview; "Hide" collapses the source). Rendering never
// touches the document. Mermaid (large) is loaded only when a mermaid block is
// first shown, renders one diagram at a time, and follows the light/dark theme.

import type { BlockEditFeatureConfig } from '@milkdown/crepe/feature/block-edit'
import type { CodeBlockConfig } from '@milkdown/kit/component/code-block'
import { commandsCtx } from '@milkdown/kit/core'
import { Plugin, PluginKey } from '@milkdown/kit/prose/state'
import type { EditorView } from '@milkdown/kit/prose/view'
import {
  addBlockTypeCommand,
  clearTextInCurrentBlockCommand,
  codeBlockSchema,
} from '@milkdown/kit/preset/commonmark'
import { $prose } from '@milkdown/kit/utils'
import { icons } from './icons'

type Mermaid = (typeof import('mermaid'))['default']

const isMermaid = (language: string) => language.toLowerCase() === 'mermaid'

let loading: Promise<Mermaid> | null = null
const load = () => (loading ??= import('mermaid').then((m) => m.default))

function isDark(): boolean {
  const forced = document.documentElement.dataset.theme
  return forced ? forced === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
}

let queue: Promise<unknown> = Promise.resolve()
let renders = 0

/** Render `source` to SVG markup, or an error element. Renders run one at a time. */
function render(source: string): Promise<string | HTMLElement> {
  const job = queue.then(async () => {
    const mermaid = await load()
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: isDark() ? 'dark' : 'default',
      fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--font-text').trim() || undefined,
    })
    try {
      const { svg } = await mermaid.render(`marq-mermaid-${++renders}`, source)
      return svg
    } catch (e) {
      const error = document.createElement('div')
      error.className = 'mermaid-error'
      error.setAttribute('role', 'alert')
      error.textContent = `Diagram error: ${e instanceof Error ? e.message : String(e)}`
      return error
    }
  })
  queue = job
  return job
}

/** Crepe code-block `renderPreview` for mermaid blocks; other languages fall through. */
export const renderMermaidPreview: CodeBlockConfig['renderPreview'] = (language, content, applyPreview) => {
  if (!isMermaid(language) || content.trim() === '') return null
  void render(content).then(applyPreview)
  return undefined
}

/** Re-render shown diagrams when the theme changes (the SVG has colors baked in). */
export const mermaidTheme = $prose(
  () =>
    new Plugin({
      key: new PluginKey('marq-mermaid-theme'),
      view(view: EditorView) {
        const rerender = () => {
          view.state.doc.descendants((node, pos) => {
            if (node.type.name !== 'code_block' || !isMermaid(String(node.attrs.language ?? ''))) return
            const preview = (view.nodeDOM(pos) as HTMLElement | null)?.querySelector<HTMLElement>('.preview')
            if (!preview?.firstChild || node.textContent.trim() === '') return
            void render(node.textContent).then((result) => {
              // Mermaid's strict mode sanitizes labels; the element path is our own error node.
              if (typeof result === 'string') preview.innerHTML = result
              else preview.replaceChildren(result)
            })
          })
        }
        const scheme = matchMedia('(prefers-color-scheme: dark)')
        const attr = new MutationObserver(rerender)
        attr.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
        scheme.addEventListener('change', rerender)
        return {
          destroy() {
            attr.disconnect()
            scheme.removeEventListener('change', rerender)
          },
        }
      },
    })
)

type MenuBuilder = Parameters<NonNullable<BlockEditFeatureConfig['buildMenu']>>[0]

/** Slash-menu "Diagram": a mermaid block with a starter flowchart. */
export function addDiagramMenu(builder: MenuBuilder): void {
  builder.getGroup('advanced').addItem('mermaid', {
    label: 'Diagram',
    icon: icons.diagram,
    onRun: (ctx) => {
      const commands = ctx.get(commandsCtx)
      const type = codeBlockSchema.type(ctx)
      commands.call(clearTextInCurrentBlockCommand.key)
      commands.call(addBlockTypeCommand.key, {
        nodeType: type.create({ language: 'mermaid' }, type.schema.text('flowchart TD\n  A[Start] --> B[End]')),
      })
    },
  })
}
