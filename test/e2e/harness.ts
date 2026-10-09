// Helpers for driving the browser harness (test/harness) from Playwright.

import { type Page, expect } from '@playwright/test'

declare global {
  interface Window {
    harness: {
      files: Map<string, string>
      binaries: Map<string, Uint8Array>
      log: { cmd: string; args: unknown }[]
      menu(id: string): void
      emit(event: string, payload: unknown): void
      dialogs: unknown[]
      dialogAnswer: string
      platform: 'macos' | 'windows'
      savePath: string
    }
  }
}

export const DOC = '/docs/test.md'

export interface HarnessOptions {
  /** Emulate the Windows webview (asset URLs, save dialog paths). */
  platform?: 'macos' | 'windows'
}

const platformQuery = (options: HarnessOptions) => (options.platform ? `platform=${options.platform}` : '')

/** Open `markdown` as a file in a fresh window and wait for the editor. */
export async function openDoc(page: Page, markdown: string, path = DOC, options: HarnessOptions = {}): Promise<void> {
  const file = `file=${encodeURIComponent(path)}&seed=${encodeURIComponent(markdown)}`
  await page.goto(`/test/harness/?${[file, platformQuery(options)].filter(Boolean).join('&')}`)
  await page.locator('.ProseMirror').waitFor()
}

/** A new, untitled window. */
export async function openBlank(page: Page, options: HarnessOptions = {}): Promise<void> {
  await page.goto(`/test/harness/?${platformQuery(options)}`)
  await page.locator('.ProseMirror').waitFor()
}

export const menu = (page: Page, id: string) => page.evaluate((id) => window.harness.menu(id), id)

export const readFile = (page: Page, path = DOC) =>
  page.evaluate((path) => window.harness.files.get(path) ?? null, path)

/** Save via the menu and return what was written to disk. */
export async function save(page: Page, path = DOC): Promise<string> {
  const before = await page.evaluate(() => window.harness.log.filter((l) => l.cmd === 'write_text_file').length)
  await menu(page, 'file.save')
  await expect
    .poll(() => page.evaluate(() => window.harness.log.filter((l) => l.cmd === 'write_text_file').length))
    .toBeGreaterThan(before)
  return (await readFile(page, path))!
}

/** Select the first occurrence of `text` inside the editor, as a user would by dragging. */
export async function selectText(page: Page, text: string, within = '.ProseMirror', collapse = false): Promise<void> {
  await page.evaluate(
    ({ text, within, collapse }) => {
      const root = document.querySelector(within)!
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const i = node.textContent!.indexOf(text)
        if (i === -1) continue
        const range = document.createRange()
        range.setStart(node, i)
        range.setEnd(node, collapse ? i : i + text.length)
        const sel = window.getSelection()!
        sel.removeAllRanges()
        sel.addRange(range)
        return
      }
      throw new Error(`text not found: ${text}`)
    },
    { text, within, collapse }
  )
  await page.locator('.ProseMirror').focus()
  // ProseMirror picks up DOM selection changes asynchronously.
  await page.waitForTimeout(50)
}

/** Put the caret right before `text`. */
export const caretBefore = (page: Page, text: string) => selectText(page, text, '.ProseMirror', true)

/** Put the caret at the end of the block containing `text`. */
export async function caretAfter(page: Page, text: string): Promise<void> {
  await page.locator('.ProseMirror').getByText(text, { exact: false }).first().click()
  await page.keyboard.press('End')
}

/** Commands invoked on the (mocked) backend, by name. */
export const invoked = (page: Page, cmd: string) =>
  page.evaluate((cmd) => window.harness.log.filter((l) => l.cmd === cmd).map((l) => l.args), cmd)

export const title = async (page: Page) => {
  const titles = (await invoked(page, 'plugin:window|set_title')) as { value: string }[]
  return titles.at(-1)?.value
}
