// The frontend with Windows paths: drive letters, backslashes, network shares
// and the Windows asset URL form (http://asset.localhost/<path>), as the
// Windows webview sees them. Runs the harness with ?platform=windows.

import { type Page, expect, test } from '@playwright/test'
import { caretAfter, invoked, menu, openBlank, openDoc, readFile, save, title } from './harness'

const windows = { platform: 'windows' } as const
const ASSET = 'http://asset.localhost/'

/** Local file paths the images in the editor load, decoded from their asset URLs. */
async function imagePaths(page: Page): Promise<string[]> {
  const srcs = await page
    .locator('.ProseMirror img:not(.ProseMirror-separator)')
    .evaluateAll((els) => els.map((e) => e.getAttribute('src') ?? ''))
  return srcs.map((s) => (s.startsWith(ASSET) ? decodeURIComponent(s.slice(ASSET.length)) : s))
}

test('relative, absolute, file:// and UNC images resolve to Windows asset URLs', async ({ page }) => {
  const doc = 'C:\\Users\\Zoë\\Notes & Ideas\\doc.md'
  const md = [
    '![a](./img/cat.png)',
    '![b](../shared/a%20b.png)',
    '![c](/root.png)',
    '![d](D:\\pics\\x.png)',
    '![e](file:///C:/f/y.png)',
    // Markdown reads `\\` as an escaped backslash, so a UNC path is written \\\\server\share.
    '![f](\\\\\\\\server\\share\\z.png)',
    '![g](https://example.com/w.png)',
    '',
  ].join('\n\n')
  await openDoc(page, md, doc, windows)
  await expect.poll(() => imagePaths(page)).toEqual([
    'C:\\Users\\Zoë\\Notes & Ideas\\img\\cat.png',
    'C:\\Users\\Zoë\\shared\\a b.png',
    'C:\\root.png',
    'D:\\pics\\x.png',
    'C:\\f\\y.png',
    '\\\\server\\share\\z.png',
    'https://example.com/w.png',
  ])
  // Resolution is display-only: the file keeps its own spelling.
  expect(await save(page, doc)).toBe(md)
})

test('title and backend path use the Windows file name', async ({ page }) => {
  const doc = 'C:\\Users\\me\\Report.markdown'
  await openDoc(page, 'Hello.\n', doc, windows)
  await expect.poll(() => title(page)).toBe('Report.markdown')
  await expect.poll(() => invoked(page, 'set_document_path')).toEqual([{ path: doc }])
})

test('a document at a drive root resolves images beside it', async ({ page }) => {
  await openDoc(page, '![a](img/a.png)\n', 'C:\\readme.md', windows)
  await expect.poll(() => imagePaths(page)).toEqual(['C:\\img\\a.png'])
})

test('a document on a network share resolves images on the share', async ({ page }) => {
  await openDoc(page, '![a](img/a.png)\n\n![b](../../up.png)\n', '\\\\server\\share\\docs\\a.md', windows)
  await expect.poll(() => imagePaths(page)).toEqual(['\\\\server\\share\\docs\\img\\a.png', '\\\\server\\share\\up.png'])
})

test('CRLF and BOM survive an edit and save', async ({ page }) => {
  const doc = 'C:\\notes\\crlf.md'
  await openDoc(page, '\ufeff# Head\r\n\r\nBody text.\r\n', doc, windows)
  await caretAfter(page, 'Body text.')
  await page.keyboard.type(' More.', { delay: 25 })
  expect(await save(page, doc)).toBe('\ufeff# Head\r\n\r\nBody text. More.\r\n')
})

test('Save As to another drive re-resolves images against the new folder', async ({ page }) => {
  const doc = 'C:\\notes\\doc.md'
  await openDoc(page, '![a](img/a.png)\n', doc, windows)
  await expect.poll(() => imagePaths(page)).toEqual(['C:\\notes\\img\\a.png'])
  await page.evaluate(() => (window.harness.savePath = 'D:\\Backup\\copy.md'))
  await menu(page, 'file.saveAs')
  await expect.poll(() => readFile(page, 'D:\\Backup\\copy.md')).toBe('![a](img/a.png)\n')
  await expect.poll(() => title(page)).toBe('copy.md')
  await expect.poll(() => imagePaths(page)).toEqual(['D:\\Backup\\img\\a.png'])
})

test('untitled Save uses the dialog path', async ({ page }) => {
  await openBlank(page, windows)
  await page.locator('.ProseMirror').click()
  await page.keyboard.type('Fresh', { delay: 25 })
  await menu(page, 'file.save')
  await expect.poll(() => readFile(page, 'C:\\Users\\me\\Documents\\saved.md')).toBe('Fresh\n')
  await expect.poll(() => title(page)).toBe('saved.md')
})

test('a file handed over by Explorer opens in a blank window', async ({ page }) => {
  await openBlank(page, windows)
  const path = 'C:\\Users\\me\\Desktop\\From Explorer.md'
  await page.evaluate((p) => window.harness.files.set(p, '# Other\n\n![x](x.png)\n'), path)
  await page.evaluate((p) => window.harness.emit('open-path', p), path)
  await expect(page.locator('.ProseMirror h1')).toContainText('Other')
  await expect.poll(() => title(page)).toBe('From Explorer.md')
  await expect.poll(() => imagePaths(page)).toEqual(['C:\\Users\\me\\Desktop\\x.png'])
})
