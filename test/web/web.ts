// Helpers for driving the web viewer (web/index.html) from Playwright.

import { type Page, expect } from '@playwright/test'

declare global {
  interface Window {
    /** Writes recorded by the fake File System Access API. */
    fsaWrites: { name: string; contents: string }[]
    fsaPicked: string[]
  }
}

export const WEB = '/web/'

export async function gotoWeb(page: Page, query = ''): Promise<void> {
  await page.goto(WEB + query)
  await page.locator('.web-bar').waitFor()
}

export const editor = (page: Page) => page.locator('.ProseMirror')
export const docTitle = (page: Page) => page.getByTestId('doc-title')

/** Remove the File System Access API, as in Firefox and Safari. */
export async function withoutFileSystemAccess(page: Page): Promise<void> {
  await page.addInitScript(() => {
    for (const name of ['showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker']) {
      delete (window as unknown as Record<string, unknown>)[name]
    }
  })
}

/**
 * A fake File System Access API: the open picker returns `files` in order,
 * the save picker returns a new handle named `saveAs`; writes are recorded.
 */
export async function fakeFileSystemAccess(page: Page, files: { name: string; text: string }[], saveAs = 'saved.md') {
  await page.addInitScript(
    ({ files, saveAs }) => {
      window.fsaWrites = []
      window.fsaPicked = []
      const handle = (name: string, text: string) => ({
        kind: 'file',
        name,
        getFile: async () => new File([text], name, { type: 'text/markdown' }),
        createWritable: async () => {
          let contents = ''
          return {
            write: async (chunk: string) => void (contents += chunk),
            close: async () => void window.fsaWrites.push({ name, contents }),
          }
        },
      })
      const queue = [...files]
      Object.assign(window, {
        showOpenFilePicker: async () => {
          const next = queue.shift()
          if (!next) throw new DOMException('The user aborted a request.', 'AbortError')
          window.fsaPicked.push(next.name)
          return [handle(next.name, next.text)]
        },
        showSaveFilePicker: async (options: { suggestedName?: string }) => {
          window.fsaPicked.push(`save:${options.suggestedName}`)
          return handle(saveAs, '')
        },
      })
    },
    { files, saveAs }
  )
}

/** Dispatch a drop of a file onto `selector`, as dragging from the desktop does. */
export async function dropFile(page: Page, selector: string, name: string, text: string, type = '') {
  const transfer = await page.evaluateHandle(
    ({ name, text, type }) => {
      const dt = new DataTransfer()
      dt.items.add(new File([text], name, { type }))
      return dt
    },
    { name, text, type }
  )
  await page.dispatchEvent(selector, 'dragenter', { dataTransfer: transfer })
  await page.dispatchEvent(selector, 'dragover', { dataTransfer: transfer })
  await page.dispatchEvent(selector, 'drop', { dataTransfer: transfer })
}

/** Whether leaving the page now would be stopped by the unsaved-changes guard. */
export const leaveIsGuarded = (page: Page) =>
  page.evaluate(() => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  })

export async function typeAtEnd(page: Page, blockText: string, text: string) {
  await editor(page).getByText(blockText, { exact: false }).first().click()
  await page.keyboard.press('End')
  await page.keyboard.type(text, { delay: 20 })
}

export const noHorizontalScroll = async (page: Page) => {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll).toBeLessThanOrEqual(client)
}
