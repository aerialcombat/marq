// The web viewer's page chrome: toolbar, landing (empty / loading / error),
// prompts and notices. DOM only — every decision is made by the controller.

import type { ThemePreference } from '../app/preferences'
import { type IconName, icon } from './icons'

export interface ViewActions {
  open(): void
  save(): void
  toggleSource(): void
  cycleTheme(): void
  openUrl(url: string): void
  newDocument(): void
  trySample(): void
}

export type LandingState =
  | { kind: 'empty' }
  | { kind: 'loading'; what: string }
  | { kind: 'error'; message: string; retry?: () => void }

export interface WebView {
  readonly editorRoot: HTMLElement
  showLanding(state: LandingState): void
  showDocument(): void
  setTitle(title: string): void
  setSaveMode(mode: 'save' | 'download'): void
  setTheme(theme: ThemePreference): void
  setSourceMode(on: boolean): void
  setDropTarget(active: boolean): void
  notify(text: string): void
  askUnsaved(name: string): Promise<'save' | 'discard' | 'cancel'>
}

type Attrs = Record<string, string | boolean | undefined>

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [name, value] of Object.entries(attrs)) {
    if (value === false || value === undefined) continue
    el.setAttribute(name, value === true ? '' : value)
  }
  el.append(...children)
  return el
}

function toolButton(name: IconName, label: string, onClick: () => void, attrs: Attrs = {}) {
  const text = h('span', { class: 'web-tool-label' }, label)
  const button = h('button', { type: 'button', class: 'web-tool', title: label, 'aria-label': label, ...attrs }, icon(name), text)
  button.addEventListener('click', onClick)
  return {
    button,
    set(nextIcon: IconName, nextLabel: string) {
      button.replaceChildren(icon(nextIcon), text)
      text.textContent = nextLabel
      button.title = nextLabel
      button.setAttribute('aria-label', nextLabel)
    },
  }
}

const themeLabels: Record<ThemePreference, string> = {
  system: 'Theme: match system',
  light: 'Theme: light',
  dark: 'Theme: dark',
}

export function createView(root: HTMLElement, actions: ViewActions): WebView {
  // Toolbar
  const title = h('span', { class: 'web-title', 'data-testid': 'doc-title' })
  const openTool = toolButton('open', 'Open', actions.open, { 'data-action': 'open' })
  const saveTool = toolButton('save', 'Save', actions.save, { 'data-action': 'save' })
  const sourceTool = toolButton('source', 'Source', actions.toggleSource, {
    'data-action': 'source',
    'aria-pressed': 'false',
  })
  const themeTool = toolButton('system', themeLabels.system, actions.cycleTheme, { 'data-action': 'theme' })
  const bar = h(
    'header',
    { class: 'web-bar' },
    h('span', { class: 'web-brand' }, icon('logo'), h('span', { class: 'web-brand-name' }, 'marq')),
    title,
    h('nav', { class: 'web-tools', 'aria-label': 'Document' }, openTool.button, saveTool.button, sourceTool.button, themeTool.button)
  )

  // Landing: a hero with the ways in, the product itself, and why it's different.
  const openButton = h('button', { type: 'button', class: 'web-button web-button-ink' }, icon('open'), 'Open a file')
  openButton.addEventListener('click', actions.open)
  const newButton = h('button', { type: 'button', class: 'web-button web-button-quiet' }, 'New document')
  newButton.addEventListener('click', actions.newDocument)

  const urlInput = h('input', {
    id: 'web-url',
    class: 'web-input',
    type: 'url',
    name: 'url',
    inputmode: 'url',
    autocomplete: 'url',
    spellcheck: 'false',
    placeholder: 'or paste a link to a .md file',
    required: true,
  })
  const urlForm = h(
    'form',
    { class: 'web-url' },
    h('label', { class: 'web-visually-hidden', for: 'web-url' }, 'Or open from a link'),
    urlInput,
    h('button', { type: 'submit', class: 'web-url-go', 'aria-label': 'Open' }, icon('arrow'))
  )
  urlForm.addEventListener('submit', (e) => {
    e.preventDefault()
    actions.openUrl(urlInput.value)
  })

  const statusText = h('p', { class: 'web-status-text' })
  const retryButton = h('button', { type: 'button', class: 'web-button' }, 'Try again')
  const status = h('div', { class: 'web-status', hidden: true }, statusText, retryButton)

  const sampleButton = h('button', { type: 'button', class: 'web-link' }, 'Try it with a sample', icon('arrow'))
  sampleButton.addEventListener('click', actions.trySample)

  // The picture is decorative; clicking it does what its caption button does.
  const preview = samplePreview()
  preview.addEventListener('click', actions.trySample)

  const landing = h(
    'section',
    { class: 'web-landing', 'aria-labelledby': 'web-landing-title', 'data-testid': 'drop-zone' },
    h(
      'div',
      { class: 'web-hero' },
      h('p', { class: 'web-comment web-rise' }, '/* a markdown editor that stays out of the way */'),
      h(
        'h1',
        { id: 'web-landing-title', class: 'web-headline web-rise' },
        'Markdown, ',
        h('br', { class: 'web-break' }),
        'beautifully ',
        h('em', { class: 'web-marked' }, 'marked up'),
        '.'
      ),
      h(
        'p',
        { class: 'web-lede web-rise' },
        'Open any .md file and read it the way it’s meant to look. Edit right on the page — Marq saves plain Markdown and never reformats the lines you didn’t touch.'
      ),
      h('div', { class: 'web-actions web-rise' }, openButton, newButton),
      h('div', { class: 'web-rise web-url-wrap' }, urlForm),
      status,
      h('p', { class: 'web-hint web-rise' }, 'You can also drop a file anywhere on this page, or paste Markdown.')
    ),
    h(
      'figure',
      { class: 'web-showcase web-rise' },
      preview,
      h(
        'figcaption',
        { class: 'web-showcase-caption' },
        h('span', { class: 'web-showcase-note' }, 'Hover the page to see the Markdown underneath.'),
        sampleButton
      )
    ),
    features(),
    h(
      'footer',
      { class: 'web-footer' },
      h('span', { class: 'web-footer-brand' }, icon('logo'), 'marq'),
      h('p', { class: 'web-comment' }, '/* your files never leave this browser */')
    ),
    h('div', { class: 'web-drop-overlay', 'aria-hidden': 'true' }, h('span', {}, 'Drop to open'))
  )

  const editorRoot = h('main', { id: 'editor', class: 'editor-root web-editor', hidden: true })
  const notice = h('div', { class: 'web-notice', role: 'status', 'aria-live': 'polite', hidden: true })

  // Unsaved-changes prompt
  const dialogText = h('p', { id: 'web-dialog-text', class: 'web-dialog-text' })
  const choiceButton = (choice: string, label: string, primary = false) =>
    h('button', { value: choice, class: `web-button${primary ? ' web-button-primary' : ''}` }, label)
  const dialog = h(
    'dialog',
    { class: 'web-dialog', 'aria-labelledby': 'web-dialog-text' },
    h(
      'form',
      { method: 'dialog' },
      dialogText,
      h(
        'div',
        { class: 'web-dialog-actions' },
        choiceButton('discard', 'Don’t Save'),
        h('span', { class: 'web-spacer' }),
        choiceButton('cancel', 'Cancel'),
        choiceButton('save', 'Save', true)
      )
    )
  )

  root.append(bar, landing, editorRoot, notice, dialog)

  let noticeTimer = 0
  const showStatus = (text: string | null, error = false, retry?: () => void) => {
    status.hidden = text === null
    statusText.textContent = text ?? ''
    status.classList.toggle('is-error', error)
    status.setAttribute('role', error ? 'alert' : 'status')
    retryButton.hidden = !retry
    retryButton.onclick = retry ? () => retry() : null
  }

  return {
    editorRoot,
    showLanding(state) {
      root.dataset.view = 'landing'
      landing.hidden = false
      editorRoot.hidden = true
      // The hero has its own Open; the bar keeps the name and the theme.
      openTool.button.hidden = saveTool.button.hidden = sourceTool.button.hidden = true
      title.textContent = ''
      if (state.kind === 'empty') showStatus(null)
      else if (state.kind === 'loading') showStatus(`Loading ${state.what}…`)
      else showStatus(state.message, true, state.retry)
      landing.setAttribute('aria-busy', String(state.kind === 'loading'))
    },
    showDocument() {
      root.dataset.view = 'document'
      landing.hidden = true
      editorRoot.hidden = false
      openTool.button.hidden = saveTool.button.hidden = sourceTool.button.hidden = false
    },
    setTitle(text) {
      title.textContent = text
    },
    setSaveMode(mode) {
      saveTool.set('save', mode === 'save' ? 'Save' : 'Download')
    },
    setTheme(theme) {
      themeTool.set(theme, themeLabels[theme])
    },
    setSourceMode(on) {
      sourceTool.button.setAttribute('aria-pressed', String(on))
    },
    setDropTarget(active) {
      root.classList.toggle('is-drop-target', active)
    },
    notify(text) {
      notice.textContent = text
      notice.hidden = false
      clearTimeout(noticeTimer)
      noticeTimer = window.setTimeout(() => (notice.hidden = true), 6000)
    },
    askUnsaved(name) {
      dialogText.textContent = `Do you want to save the changes you made to “${name}”?`
      dialog.returnValue = 'cancel'
      dialog.showModal()
      return new Promise((resolve) => {
        dialog.addEventListener(
          'close',
          () => resolve(dialog.returnValue === 'save' || dialog.returnValue === 'discard' ? dialog.returnValue : 'cancel'),
          { once: true }
        )
      })
    },
  }
}

/** Syntax a Marq document hides until you look: the Markdown under the rendering. */
const mk = (text: string) => h('span', { class: 'web-mk' }, text)

/** A static picture of a Marq document in a window — what the editor looks like. */
function samplePreview(): HTMLElement {
  const doc = h(
    'div',
    { class: 'web-sample' },
    h('h2', {}, mk('## '), 'Launch notes'),
    h(
      'p',
      {},
      'We ship on ',
      mk('**'),
      h('strong', {}, 'Thursday'),
      mk('**'),
      '. Everything else is ',
      mk('_'),
      h('em', {}, 'nice to have'),
      mk('_'),
      '.',
      h('span', { class: 'web-caret' })
    ),
    h(
      'div',
      { class: 'web-sample-callout' },
      h('p', { class: 'web-sample-callout-title' }, mk('> [!TIP]'), h('span', { class: 'web-mk-alt' }, 'Tip')),
      h('p', {}, mk('> '), 'Lines you didn’t touch are saved exactly as they were.')
    ),
    h(
      'ul',
      { class: 'web-sample-tasks' },
      h('li', { class: 'is-done' }, mk('- [x] '), h('span', {}, 'Write the changelog')),
      h('li', {}, mk('- [ ] '), h('span', {}, 'Record the demo')),
      h('li', {}, mk('- [ ] '), h('span', {}, 'Tell the team'))
    ),
    h(
      'pre',
      {},
      h('span', { class: 'web-mk web-mk-line' }, '```js'),
      h('code', {}, h('span', { class: 'tok-keyword' }, 'const'), ' release = ', h('span', { class: 'tok-string' }, "'v1.0'")),
      h('span', { class: 'web-mk web-mk-line' }, '```')
    )
  )
  const outline = h(
    'nav',
    { class: 'web-window-outline' },
    h('p', { class: 'web-window-outline-title' }, 'Outline'),
    h('p', { class: 'is-current' }, 'Launch notes'),
    h('p', { class: 'is-nested' }, 'Checklist'),
    h('p', { class: 'is-nested' }, 'Release'),
    h('p', {}, 'Retro')
  )
  return h(
    'div',
    { class: 'web-window', 'aria-hidden': 'true' },
    h(
      'div',
      { class: 'web-window-bar' },
      h('span', { class: 'web-window-dots' }),
      h('span', { class: 'web-window-title' }, 'launch-notes.md')
    ),
    h('div', { class: 'web-window-body' }, outline, doc)
  )
}

/** Three reasons, each with a small picture of the thing it describes. */
function features(): HTMLElement {
  const card = (title: string, text: string, art: HTMLElement) =>
    h('li', { class: 'web-feature' }, art, h('h3', { class: 'web-feature-title' }, title), h('p', { class: 'web-feature-text' }, text))

  const diff = h(
    'div',
    { class: 'web-art web-art-diff', 'aria-hidden': 'true' },
    ...(
      [
        ['same', '# Roadmap'],
        ['same', '* Ship the beta'],
        ['old', '* Fix the bugs'],
        ['new', '* Fix the last bugs'],
        ['same', '* Celebrate'],
      ] as const
    ).map(([kind, line]) => h('code', { class: `is-${kind}` }, line))
  )

  const slash = h(
    'div',
    { class: 'web-art web-art-slash', 'aria-hidden': 'true' },
    h('code', { class: 'web-art-typed' }, '/ca', h('span', { class: 'web-caret' })),
    h(
      'ul',
      { class: 'web-art-menu' },
      h('li', { class: 'is-active' }, h('span', { class: 'web-art-glyph' }, '!'), 'Callout'),
      h('li', {}, h('span', { class: 'web-art-glyph' }, '☐'), 'To-do list'),
      h('li', {}, h('span', { class: 'web-art-glyph' }, '⌗'), 'Table'),
      h('li', {}, h('span', { class: 'web-art-glyph' }, '◇'), 'Diagram')
    )
  )

  const local = h(
    'div',
    { class: 'web-art web-art-local', 'aria-hidden': 'true' },
    h('div', { class: 'web-art-file' }, h('span', { class: 'web-art-file-ext' }, '.md'), h('span', {}, 'notes.md')),
    h('div', { class: 'web-art-path' }, h('span', {}, 'disk'), h('span', { class: 'web-art-arrow' }), h('span', {}, 'browser')),
    h('p', { class: 'web-art-badge' }, '0 bytes uploaded')
  )

  return h(
    'section',
    { class: 'web-features', 'aria-labelledby': 'web-features-title' },
    h('h2', { id: 'web-features-title', class: 'web-features-title' }, 'Made for files you care about'),
    h(
      'ul',
      { class: 'web-feature-list' },
      card(
        'Never reformats your file',
        'Change one word and one word changes. Your spacing, list markers and line endings stay exactly as you wrote them.',
        diff
      ),
      card(
        'Blocks, the easy way',
        'Type / for headings, tables, callouts and diagrams. Drag any block by its handle, Notion-style.',
        slash
      ),
      card(
        'Private by design',
        'Files are read and saved right here in your browser. There is no account and no server to send them to.',
        local
      )
    )
  )
}
