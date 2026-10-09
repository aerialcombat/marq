import { describe, expect, test } from 'vitest'
import { resolveSource } from '../src/app/paths'
import { LoadError, fetchMarkdown, isMarkdownFile, nameFromUrl, toRawUrl } from '../src/web/load'

describe('toRawUrl', () => {
  test.each([
    ['https://github.com/o/r/blob/main/docs/a.md', 'https://raw.githubusercontent.com/o/r/main/docs/a.md'],
    ['https://github.com/o/r/raw/v1.2/README.md', 'https://raw.githubusercontent.com/o/r/v1.2/README.md'],
    ['https://gist.github.com/me/abc123', 'https://gist.githubusercontent.com/me/abc123/raw'],
    ['https://raw.githubusercontent.com/o/r/main/a.md', 'https://raw.githubusercontent.com/o/r/main/a.md'],
    ['  https://example.org/x.md  ', 'https://example.org/x.md'],
  ])('%s', (input, raw) => {
    expect(toRawUrl(input).href).toBe(raw)
  })

  test('rejects non-web addresses', () => {
    expect(() => toRawUrl('notes.md')).toThrow(LoadError)
    expect(() => toRawUrl('file:///etc/hosts')).toThrow(/http and https/)
    expect(() => toRawUrl('javascript:alert(1)')).toThrow(LoadError)
  })
})

const respond = (body: BodyInit | null, init: ResponseInit = {}) => async () => new Response(body, init)

describe('fetchMarkdown', () => {
  test('keeps the BOM and the exact bytes', async () => {
    const text = '﻿# T\r\n'
    const doc = await fetchMarkdown('https://example.org/t.md', respond(text, { headers: { 'content-type': 'text/plain' } }))
    expect(doc.text).toBe(text)
    expect(doc.url).toBe('https://example.org/t.md')
  })

  test('explains network / CORS failures, HTTP errors and HTML pages', async () => {
    const offline = async () => {
      throw new TypeError('Failed to fetch')
    }
    await expect(fetchMarkdown('https://example.org/a.md', offline)).rejects.toThrow(/CORS/)
    await expect(fetchMarkdown('https://example.org/a.md', respond('', { status: 404 }))).rejects.toThrow(/404/)
    await expect(fetchMarkdown('https://example.org/a.md', respond('', { status: 500 }))).rejects.toThrow(/500/)
    await expect(
      fetchMarkdown('https://example.org/a', respond('<html>', { headers: { 'content-type': 'text/html; charset=utf-8' } }))
    ).rejects.toThrow(/web page/)
  })
})

test('isMarkdownFile', () => {
  expect(isMarkdownFile({ name: 'a.md', type: '' })).toBe(true)
  expect(isMarkdownFile({ name: 'A.MARKDOWN', type: '' })).toBe(true)
  expect(isMarkdownFile({ name: 'notes', type: 'text/plain' })).toBe(true)
  expect(isMarkdownFile({ name: 'pic.png', type: 'image/png' })).toBe(false)
})

test('nameFromUrl', () => {
  expect(nameFromUrl('https://x.org/a/My%20Notes.md')).toBe('My Notes.md')
  expect(nameFromUrl('https://x.org/')).toBe('Untitled.md')
})

test('relative images of a fetched document resolve to absolute URLs', () => {
  const doc = 'https://raw.githubusercontent.com/o/r/main/docs/a.md'
  expect(resolveSource(doc, 'img/x.png')).toEqual({ kind: 'url', url: 'https://raw.githubusercontent.com/o/r/main/docs/img/x.png' })
  expect(resolveSource(doc, '../y.png')).toEqual({ kind: 'url', url: 'https://raw.githubusercontent.com/o/r/main/y.png' })
  expect(resolveSource(doc, '/root.png')).toEqual({ kind: 'url', url: 'https://raw.githubusercontent.com/root.png' })
  expect(resolveSource(doc, 'https://cdn.example/z.png')).toEqual({ kind: 'url', url: 'https://cdn.example/z.png' })
})
