// Rich blocks that still save as standard Markdown: callouts (GitHub alerts),
// pasted/dropped images, Mermaid diagrams.

import { type Page, expect, test } from '@playwright/test'
import { caretAfter, openDoc, save } from './harness'

const editor = (page: Page) => page.locator('.ProseMirror')
const typeText = (page: Page, text: string) => page.keyboard.type(text, { delay: 25 })

async function newLineAfter(page: Page, text: string) {
  await caretAfter(page, text)
  await page.keyboard.press('Enter')
}

test.describe('callouts', () => {
  test('render as a callout box with icon and type', async ({ page }) => {
    await openDoc(page, '> [!WARNING]\n> Mind the gap.\n')
    const box = editor(page).locator('.callout')
    await expect(box).toHaveClass(/callout-warning/)
    await expect(box).toHaveAttribute('role', 'note')
    await expect(box.locator('.callout-icon svg')).toBeVisible()
    await expect(box.getByRole('combobox', { name: 'Callout type' })).toHaveValue('warning')
    await expect(box.locator('.callout-body')).toHaveText('Mind the gap.')
  })

  test('slash menu inserts a callout that saves as a GitHub alert', async ({ page }) => {
    await openDoc(page, 'First.\n')
    await newLineAfter(page, 'First.')
    await typeText(page, '/callout')
    const slash = page.locator('.milkdown-slash-menu')
    await expect(slash.getByText('Note callout', { exact: true })).toBeVisible()
    await expect(slash.getByText('Caution callout', { exact: true })).toBeVisible()
    await slash.getByText('Tip callout', { exact: true }).click()
    await typeText(page, 'Use [brackets] freely')
    expect(await save(page)).toBe('First.\n\n> [!TIP]\n> Use \\[brackets] freely\n')
  })

  test('changing the type rewrites only the marker', async ({ page }) => {
    const source = 'Intro   *kept*.\n\n> [!note]\n> Body text.\n'
    await openDoc(page, source)
    await editor(page).getByRole('combobox', { name: 'Callout type' }).selectOption('caution')
    await expect(editor(page).locator('.callout')).toHaveClass(/callout-caution/)
    expect(await save(page)).toBe('Intro   *kept*.\n\n> [!caution]\n> Body text.\n')
  })

  test('can turn back into a plain quote', async ({ page }) => {
    await openDoc(page, '> [!IMPORTANT]\n> Read me.\n')
    await editor(page).getByRole('combobox', { name: 'Callout type' }).selectOption({ label: 'Plain quote' })
    await expect(editor(page).locator('.callout')).toHaveCount(0)
    expect(await save(page)).toBe('> Read me.\n')
  })

  test('typing [!WARNING] at the start of a quote makes a callout', async ({ page }) => {
    await openDoc(page, 'First.\n')
    await newLineAfter(page, 'First.')
    await typeText(page, '> [!WARNING] Careful')
    await expect(editor(page).locator('.callout-warning')).toBeVisible()
    expect(await save(page)).toBe('First.\n\n> [!WARNING]\n> Careful\n')
  })

  test('editing inside keeps the marker unescaped; neighbours stay byte-identical', async ({ page }) => {
    const source = '* a\n* b\n\n> [!info]- Obsidian *title*\n> Body.\n\n> [!NOTE]\n> Untouched   spacing.\n'
    await openDoc(page, source)
    await caretAfter(page, 'Body.')
    await typeText(page, ' More.')
    expect(await save(page)).toBe(source.replace('Body.', 'Body. More.'))
  })
})
