// The web viewer: opening (link, picker, drop, paste), rendering, editing,
// saving (File System Access or download), leaving guards, layout, theme.

import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import {
  docTitle,
  dropFile,
  editor,
  fakeFileSystemAccess,
  gotoWeb,
  leaveIsGuarded,
  noHorizontalScroll,
  typeAtEnd,
  withoutFileSystemAccess,
} from './web'

const RAW = 'https://raw.githubusercontent.com/marq/docs/main/guide/intro.md'
const BLOB = 'https://github.com/marq/docs/blob/main/guide/intro.md'
const SAMPLE = '# Intro\n\nSome *text* here.\n\n![Diagram](img/diagram.png)\n\n![Logo](/logo.png)\n'
// A 1×1 transparent PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
)
const kitchenSink = readFileSync(new URL('../corpus/kitchen-sink.md', import.meta.url), 'utf8')

test.describe('landing', () => {
  test('shows a calm empty state with drop zone and link field', async ({ page }) => {
    await gotoWeb(page)
    await expect(page.getByRole('heading', { level: 1, name: 'marq' })).toBeVisible()
    await expect(page.getByTestId('drop-zone')).toContainText('drop a file anywhere')
    await expect(page.getByRole('button', { name: 'Open a file' })).toBeVisible()
    await expect(page.getByLabel('Or open from a link')).toBeVisible()
    // The hero carries the name; the bar's brand returns once a document is open.
    await expect(page.locator('.web-brand')).toBeHidden()
    await expect(page).toHaveTitle('Marq')
    // Nothing to save or switch mode on yet.
    await expect(page.locator('[data-action="save"]')).toBeHidden()
  })

  test('makes no network requests beyond the page itself', async ({ page }) => {
    const external: string[] = []
    page.on('request', (r) => !r.url().startsWith('http://localhost') && external.push(r.url()))
    await gotoWeb(page)
    await dropFile(page, '[data-testid="drop-zone"]', 'a.md', '# A\n')
    await expect(editor(page)).toContainText('A')
    expect(external).toEqual([])
  })

  test('"Try it with a sample" opens the welcome document', async ({ page }) => {
    await gotoWeb(page)
    await page.getByRole('button', { name: 'Try it with a sample' }).click()
    await expect(editor(page).getByRole('heading', { level: 1, name: 'Welcome to Marq' })).toBeVisible()
    await expect(page.locator('.web-brand')).toHaveText('Marq')
  })
})

test.describe('open from a link', () => {
  test('?url= fetches the raw file, renders it and resolves relative images', async ({ page }) => {
    const requested: string[] = []
    await page.route('https://raw.githubusercontent.com/**', (route) => {
      requested.push(route.request().url())
      if (route.request().url() === RAW) {
        return route.fulfill({ body: SAMPLE, contentType: 'text/plain; charset=utf-8', headers: { 'access-control-allow-origin': '*' } })
      }
      if (route.request().url().endsWith('/diagram.png')) return route.fulfill({ body: PNG, contentType: 'image/png' })
      return route.fulfill({ status: 404, body: '' })
    })
    await gotoWeb(page, `?url=${encodeURIComponent(BLOB)}`)
    await expect(editor(page).locator('h1')).toContainText('Intro')
    expect(requested[0]).toBe(RAW)
    await expect(docTitle(page)).toHaveText('intro.md')
    await expect(page).toHaveTitle('intro.md · Marq')
    // Relative to the source URL, not to marq's page.
    await expect(editor(page).locator('img[alt="Diagram"]')).toHaveAttribute(
      'src',
      'https://raw.githubusercontent.com/marq/docs/main/guide/img/diagram.png'
    )
    // A root-relative image resolves against the source host; it 404s, so its alt text shows.
    await expect(editor(page).locator('img[alt="Logo"]')).toHaveClass(/is-unresolved/)
    expect(requested).toContain('https://raw.githubusercontent.com/logo.png')
  })

  test('the link field opens a URL and records it in the address bar', async ({ page }) => {
    await page.route(RAW, (route) => route.fulfill({ body: SAMPLE, headers: { 'access-control-allow-origin': '*' } }))
    await gotoWeb(page)
    await page.getByLabel('Or open from a link').fill(BLOB)
    await page.locator('.web-url').getByRole('button', { name: 'Open' }).click()
    await expect(editor(page).locator('h1')).toContainText('Intro')
    expect(new URL(page.url()).searchParams.get('url')).toBe(BLOB)
  })

  test('a blocked (CORS / network) fetch shows a clear error with retry', async ({ page }) => {
    let fail = true
    await page.route('https://example.org/**', (route) =>
      fail ? route.abort('failed') : route.fulfill({ body: '# Back\n', headers: { 'access-control-allow-origin': '*' } })
    )
    await gotoWeb(page, `?url=${encodeURIComponent('https://example.org/notes.md')}`)
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('Couldn’t reach example.org')
    await expect(alert).toContainText('CORS')
    fail = false
    await alert.getByRole('button', { name: 'Try again' }).click()
    await expect(editor(page).locator('h1')).toContainText('Back')
  })

  test('a 404 and a web page are reported, not rendered', async ({ page }) => {
    await page.route('https://example.org/missing.md', (route) =>
      route.fulfill({ status: 404, body: 'nope', headers: { 'access-control-allow-origin': '*' } })
    )
    await page.route('https://example.org/page', (route) =>
      route.fulfill({ body: '<html></html>', contentType: 'text/html', headers: { 'access-control-allow-origin': '*' } })
    )
    await gotoWeb(page, `?url=${encodeURIComponent('https://example.org/missing.md')}`)
    await expect(page.getByRole('alert')).toContainText('404')
    await expect(editor(page)).toHaveCount(0)
    await page.getByLabel('Or open from a link').fill('https://example.org/page')
    await page.getByLabel('Or open from a link').press('Enter')
    await expect(page.getByRole('alert')).toContainText('returned a web page')
  })
})

test.describe('open a local file', () => {
  test('drop a .md file onto the page', async ({ page }) => {
    await gotoWeb(page)
    await dropFile(page, '[data-testid="drop-zone"]', 'dropped.md', '# Dropped\n\n- one\n- two\n')
    await expect(editor(page).locator('h1')).toContainText('Dropped')
    await expect(editor(page).locator('li')).toHaveCount(2)
    await expect(docTitle(page)).toHaveText('dropped.md')
  })

  test('dropping a non-Markdown file explains what to do', async ({ page }) => {
    await gotoWeb(page)
    await dropFile(page, '[data-testid="drop-zone"]', 'photo.png', 'x', 'image/png')
    await expect(page.getByRole('status').filter({ hasText: 'Drop a Markdown' })).toBeVisible()
    await expect(editor(page)).toHaveCount(0)
  })

  test('picker without File System Access: file input, then Download saves losslessly', async ({ page }) => {
    await withoutFileSystemAccess(page)
    await gotoWeb(page)
    await expect(page.locator('[data-action="save"]')).toHaveAttribute('aria-label', 'Download')
    const BOM = String.fromCharCode(0xfeff)
    const original = `${BOM}---\r\ntitle: Notes\r\n---\r\nKeep   *this*  exactly.\r\n\r\nEdit me\r\n`
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Open a file' }).click()
    await (await chooser).setFiles({ name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from(original) })
    await expect(editor(page)).toContainText('Edit me')
    expect(await leaveIsGuarded(page)).toBe(false)

    await typeAtEnd(page, 'Edit me', ' please')
    await expect(docTitle(page)).toHaveText('• notes.md')
    expect(await leaveIsGuarded(page)).toBe(true)

    const download = page.waitForEvent('download')
    await page.locator('[data-action="save"]').click()
    const file = await download
    expect(file.suggestedFilename()).toBe('notes.md')
    const saved = readFileSync((await file.path())!, 'utf8')
    // BOM, front matter, CRLF and the untouched paragraph's spacing survive.
    expect(saved).toBe(`${BOM}---\r\ntitle: Notes\r\n---\r\nKeep   *this*  exactly.\r\n\r\nEdit me please\r\n`)
    await expect(docTitle(page)).toHaveText('notes.md')
    expect(await leaveIsGuarded(page)).toBe(false)
  })

  test('picker with File System Access: Mod+S writes back to the same file', async ({ page }) => {
    await fakeFileSystemAccess(page, [{ name: 'todo.md', text: '# Todo\n\n- [ ] milk\n' }])
    await gotoWeb(page)
    await expect(page.locator('[data-action="save"]')).toHaveAttribute('aria-label', 'Save')
    await page.getByRole('button', { name: 'Open a file' }).click()
    await expect(editor(page).locator('h1')).toContainText('Todo')
    await typeAtEnd(page, 'milk', ' and eggs')
    await expect(docTitle(page)).toHaveText('• todo.md')
    await page.keyboard.press('ControlOrMeta+s')
    await expect.poll(() => page.evaluate(() => window.fsaWrites)).toEqual([
      { name: 'todo.md', contents: '# Todo\n\n- [ ] milk and eggs\n' },
    ])
    await expect(docTitle(page)).toHaveText('todo.md')
    // No save dialog: it went straight back to the opened file.
    expect(await page.evaluate(() => window.fsaPicked)).toEqual(['todo.md'])
  })

  test('a fetched document saves through a save picker when File System Access exists', async ({ page }) => {
    await fakeFileSystemAccess(page, [], 'local-copy.md')
    await page.route(RAW, (route) => route.fulfill({ body: SAMPLE, headers: { 'access-control-allow-origin': '*' } }))
    await gotoWeb(page, `?url=${encodeURIComponent(RAW)}`)
    await typeAtEnd(page, 'here.', ' More.')
    await page.keyboard.press('ControlOrMeta+s')
    await expect.poll(() => page.evaluate(() => window.fsaWrites.map((w) => w.name))).toEqual(['local-copy.md'])
    expect(await page.evaluate(() => window.fsaPicked)).toEqual(['save:intro.md'])
    expect(await page.evaluate(() => window.fsaWrites[0]!.contents)).toContain('Some *text* here. More.')
  })

  test('relative images of a local file fall back to their alt text', async ({ page }) => {
    await gotoWeb(page)
    await dropFile(page, '[data-testid="drop-zone"]', 'pics.md', 'Look:\n\n![A tidy desk](desk.png)\n')
    const img = editor(page).locator('img[alt="A tidy desk"]')
    await expect(img).toHaveClass(/is-unresolved/)
    await expect(img).not.toHaveAttribute('src')
  })
})

test.describe('paste', () => {
  test('pasting Markdown on the landing page starts an unsaved document', async ({ page }) => {
    await gotoWeb(page)
    await page.evaluate(() => {
      const data = new DataTransfer()
      data.setData('text/plain', '## Pasted\n\nFrom the clipboard.\n')
      document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    })
    await expect(editor(page).locator('h2')).toContainText('Pasted')
    await expect(docTitle(page)).toHaveText('• Untitled')
    expect(await leaveIsGuarded(page)).toBe(true)
  })
})

test.describe('editing session', () => {
  test('opening another file with unsaved changes asks first', async ({ page }) => {
    await gotoWeb(page)
    await dropFile(page, '[data-testid="drop-zone"]', 'first.md', 'First file.\n')
    await typeAtEnd(page, 'First file.', ' Changed.')
    await expect(docTitle(page)).toHaveText('• first.md')

    await dropFile(page, '#editor', 'second.md', 'Second file.\n')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('save the changes you made to “first.md”')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(editor(page)).toContainText('First file. Changed.')

    await dropFile(page, '#editor', 'second.md', 'Second file.\n')
    await page.getByRole('dialog').getByRole('button', { name: 'Don’t Save' }).click()
    await expect(editor(page)).toContainText('Second file.')
    await expect(docTitle(page)).toHaveText('second.md')
  })

  test('real page unload is guarded while there are unsaved changes', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'beforeunload dialogs are only surfaced by Chromium here')
    await gotoWeb(page)
    await dropFile(page, '[data-testid="drop-zone"]', 'guard.md', 'Text.\n')
    await typeAtEnd(page, 'Text.', '!')
    const dialog = page.waitForEvent('dialog')
    await page.close({ runBeforeUnload: true })
    const shown = await dialog
    expect(shown.type()).toBe('beforeunload')
    await shown.dismiss()
  })

  test('Mod+/ toggles source mode and keeps edits', async ({ page }) => {
    await gotoWeb(page)
    await dropFile(page, '[data-testid="drop-zone"]', 'mode.md', '# Mode\n\nBody.\n')
    await typeAtEnd(page, 'Body.', ' Edited.')
    await page.keyboard.press('ControlOrMeta+/')
    await expect(page.locator('.editor-source .cm-content')).toContainText('# Mode')
    await expect(page.locator('.editor-source .cm-content')).toContainText('Body. Edited.')
    await expect(page.locator('[data-action="source"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(docTitle(page)).toHaveText('• mode.md — Source')
    await page.locator('[data-action="source"]').click()
    await expect(editor(page).locator('h1')).toContainText('Mode')
    await expect(page.locator('[data-action="source"]')).toHaveAttribute('aria-pressed', 'false')
  })

  test('Mod+O opens the picker', async ({ page }) => {
    await withoutFileSystemAccess(page)
    await gotoWeb(page)
    const chooser = page.waitForEvent('filechooser')
    await page.keyboard.press('ControlOrMeta+o')
    await (await chooser).setFiles({ name: 'k.md', mimeType: 'text/markdown', buffer: Buffer.from('# K\n') })
    await expect(editor(page).locator('h1')).toContainText('K')
  })
})

test.describe('layout and theme', () => {
  test('phone width: no horizontal scrolling on the landing page or a full document', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await gotoWeb(page)
    await noHorizontalScroll(page)
    await dropFile(page, '[data-testid="drop-zone"]', 'kitchen-sink.md', kitchenSink)
    await expect(editor(page).locator('h1').first()).toBeVisible()
    await noHorizontalScroll(page)
    const root = await page.locator('#editor').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }))
    expect(root.scroll).toBeLessThanOrEqual(root.client)
    // The toolbar keeps its controls on screen (labels collapse to icons).
    for (const action of ['open', 'save', 'source', 'theme']) {
      const box = (await page.locator(`[data-action="${action}"]`).boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(360)
    }
  })

  test('follows the system dark theme and the theme toggle overrides it', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await gotoWeb(page)
    const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    expect(await bg()).toBe('rgb(30, 31, 34)')
    const toggle = page.locator('[data-action="theme"]')
    await expect(toggle).toHaveAttribute('aria-label', 'Theme: match system')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-label', 'Theme: light')
    expect(await bg()).toBe('rgb(255, 255, 255)')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-label', 'Theme: dark')
    await page.emulateMedia({ colorScheme: 'light' })
    expect(await bg()).toBe('rgb(30, 31, 34)')
    // Remembered across visits.
    await page.reload()
    await expect(page.locator('[data-action="theme"]')).toHaveAttribute('aria-label', 'Theme: dark')
    expect(await bg()).toBe('rgb(30, 31, 34)')
  })
})
