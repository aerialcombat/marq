// Window-level behavior: files, saving, unsaved-changes prompts, modes and
// view settings — the frontend half of the app, against the mocked backend.

import { readFileSync, readdirSync } from 'node:fs'
import { type Page, expect, test } from '@playwright/test'
import { DOC, caretAfter, caretBefore, invoked, menu, openBlank, openDoc, readFile, save, title } from './harness'

const typeText = (page: Page, text: string) => page.keyboard.type(text, { delay: 25 })
const requestClose = (page: Page) => page.evaluate(() => window.harness.emit('tauri://close-requested', null))
const destroyed = async (page: Page) => (await invoked(page, 'plugin:window|destroy')).length > 0

test.describe('saving', () => {
  test('title shows the file name and a dot while unsaved', async ({ page }) => {
    await openDoc(page, 'Hello.\n')
    await expect.poll(() => title(page)).toBe('test.md')
    await caretAfter(page, 'Hello.')
    await typeText(page, ' More')
    await expect.poll(() => title(page)).toBe('• test.md')
    await save(page)
    await expect.poll(() => title(page)).toBe('test.md')
  })

  test('typing then deleting it again is not a change', async ({ page }) => {
    await openDoc(page, 'Hello.\n')
    await caretAfter(page, 'Hello.')
    await typeText(page, 'ab')
    await expect.poll(() => title(page)).toBe('• test.md')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Backspace')
    await expect.poll(() => title(page)).toBe('test.md')
  })

  test('untitled document: Save asks where, then keeps that path', async ({ page }) => {
    await openBlank(page)
    await expect.poll(() => title(page)).toBe('Untitled')
    await page.locator('.ProseMirror').click()
    await typeText(page, 'Fresh notes')
    await menu(page, 'file.save')
    await expect.poll(() => readFile(page, '/docs/saved.md')).toBe('Fresh notes\n')
    expect(await invoked(page, 'plugin:dialog|save')).toHaveLength(1)
    await expect.poll(() => title(page)).toBe('saved.md')
    // Second save goes straight to the file.
    await caretAfter(page, 'Fresh notes')
    await typeText(page, '!')
    await menu(page, 'file.save')
    await expect.poll(() => readFile(page, '/docs/saved.md')).toBe('Fresh notes!\n')
    expect(await invoked(page, 'plugin:dialog|save')).toHaveLength(1)
  })

  test('Save As writes the new file and leaves the old one', async ({ page }) => {
    await openDoc(page, 'Original.\n')
    await caretAfter(page, 'Original.')
    await typeText(page, ' Edited.')
    await menu(page, 'file.saveAs')
    await expect.poll(() => readFile(page, '/docs/saved.md')).toBe('Original. Edited.\n')
    expect(await readFile(page, DOC)).toBe('Original.\n')
    await expect.poll(() => title(page)).toBe('saved.md')
  })

  test('keeps CRLF line endings, BOM and front matter', async ({ page }) => {
    const raw = '﻿---\r\ntitle: x\r\n---\r\n\r\n# Head\r\n\r\nBody text.\r\n'
    await openDoc(page, raw)
    expect(await save(page)).toBe(raw)
    await caretAfter(page, 'Body text.')
    await typeText(page, ' More.')
    expect(await save(page)).toBe('﻿---\r\ntitle: x\r\n---\r\n\r\n# Head\r\n\r\nBody text. More.\r\n')
  })

  test('unreadable file shows an error', async ({ page }) => {
    await page.goto('/test/harness/?file=/docs/missing.md')
    await expect.poll(() => page.evaluate(() => window.harness.dialogs.length)).toBe(1)
    expect(JSON.stringify(await page.evaluate(() => window.harness.dialogs[0]))).toContain('missing.md')
  })
})

test.describe('closing with unsaved changes', () => {
  test('clean document closes without asking', async ({ page }) => {
    await openDoc(page, 'Hello.\n')
    await requestClose(page)
    await expect.poll(() => destroyed(page)).toBe(true)
    expect(await page.evaluate(() => window.harness.dialogs.length)).toBe(0)
  })

  for (const [answer, closes, saved] of [
    ['Cancel', false, false],
    ['Don’t Save', true, false],
    ['Save', true, true],
  ] as const) {
    test(`asks; "${answer}"`, async ({ page }) => {
      await openDoc(page, 'Hello.\n')
      await caretAfter(page, 'Hello.')
      await typeText(page, ' Edit')
      await page.evaluate((a) => (window.harness.dialogAnswer = a), answer)
      await requestClose(page)
      await expect.poll(() => page.evaluate(() => window.harness.dialogs.length)).toBe(1)
      await page.waitForTimeout(200)
      expect(await destroyed(page)).toBe(closes)
      expect(await readFile(page)).toBe(saved ? 'Hello. Edit\n' : 'Hello.\n')
      if (!closes) expect(await invoked(page, 'cancel_quit')).toHaveLength(1)
    })
  }
})

test.describe('opening files', () => {
  test('an untouched blank window opens the file in place', async ({ page }) => {
    await openBlank(page)
    await page.evaluate(() => window.harness.files.set('/docs/other.md', '# Other\n'))
    await page.evaluate(() => window.harness.emit('open-path', '/docs/other.md'))
    await expect(page.locator('.ProseMirror h1')).toContainText('Other')
    expect(await invoked(page, 'open_in_new_window')).toHaveLength(0)
  })

  test('a window with a document opens the file in a new window', async ({ page }) => {
    await openDoc(page, 'Mine.\n')
    await page.evaluate(() => window.harness.emit('open-path', '/docs/other.md'))
    await expect.poll(() => invoked(page, 'open_in_new_window')).toEqual([{ path: '/docs/other.md' }])
    await expect(page.locator('.ProseMirror')).toContainText('Mine.')
  })

  test('reports the path to the backend (Open Recent)', async ({ page }) => {
    await openDoc(page, 'Mine.\n')
    await expect.poll(() => invoked(page, 'set_document_path')).toEqual([{ path: DOC }])
  })
})

test.describe('source mode', () => {
  test('shows the exact file text, edits carry back', async ({ page }) => {
    const md = 'Setext\n======\n\n* item\n'
    await openDoc(page, md)
    await menu(page, 'view.sourceMode')
    const cm = page.locator('.editor-source .cm-content')
    await expect(cm).toBeVisible()
    expect((await page.locator('.editor-source .cm-line').allTextContents()).join('\n')).toBe(md)
    await expect.poll(() => title(page)).toBe('test.md — Source')
    await page.locator('.editor-source .cm-line', { hasText: '* item' }).click()
    await page.keyboard.press('End')
    await typeText(page, '\nadded') // Enter continues the list, as in Typora
    await menu(page, 'view.sourceMode')
    await expect(page.locator('.ProseMirror li')).toHaveCount(2)
    expect(await save(page)).toBe('Setext\n======\n\n* item\n* added\n')
  })

  test('saving from source mode', async ({ page }) => {
    await openDoc(page, 'Hello.\n')
    await menu(page, 'view.sourceMode')
    await page.locator('.editor-source .cm-line').first().click()
    await page.keyboard.press('End')
    await typeText(page, ' *raw*')
    expect(await save(page)).toBe('Hello. *raw*\n')
  })
})

test.describe('view', () => {
  test('theme menu switches and remembers', async ({ page }) => {
    await openDoc(page, 'Hello.\n')
    await menu(page, 'view.themeDark')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const dark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    await menu(page, 'view.themeLight')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(dark)
    await menu(page, 'view.themeDark')
    await page.reload()
    await page.locator('.ProseMirror').waitFor()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await menu(page, 'view.themeSystem')
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/)
  })

  test('zoom steps and resets', async ({ page }) => {
    await openDoc(page, 'Hello.\n')
    const zooms = async () => ((await invoked(page, 'plugin:webview|set_webview_zoom')) as { value: number }[]).map((z) => z.value)
    await menu(page, 'view.zoomIn')
    await menu(page, 'view.zoomIn')
    await menu(page, 'view.zoomOut')
    await menu(page, 'view.zoomReset')
    await expect.poll(async () => (await zooms()).slice(-4)).toEqual([1.1, 1.25, 1.1, 1])
  })
})

test.describe('lossless saves in the real editor', () => {
  const corpus = readdirSync('test/corpus').filter((f) => f.endsWith('.md'))
  for (const name of corpus) {
    test(`${name}: untouched save is byte-identical`, async ({ page }) => {
      const md = readFileSync(`test/corpus/${name}`, 'utf8')
      await openDoc(page, md)
      expect(await save(page)).toBe(md)
    })
  }

  test('editing one paragraph rewrites only that paragraph', async ({ page }) => {
    const md = readFileSync('test/corpus/kitchen-sink.md', 'utf8')
    await openDoc(page, md)
    await caretBefore(page, 'An intro paragraph')
    await typeText(page, 'NEW ')
    const out = await save(page)
    const [before, after] = [md.split('\n\n'), out.split('\n\n')]
    expect(after).toHaveLength(before.length)
    const changed = before.flatMap((block, i) => (block === after[i] ? [] : [i]))
    expect(changed).toEqual([1])
    expect(after[1]).toContain('NEW An intro paragraph')
  })
})
