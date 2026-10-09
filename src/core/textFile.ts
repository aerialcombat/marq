// Byte-level conventions of a text file (BOM, line endings, front matter) are
// recorded on load and restored on save, so the editor only ever sees LF text.

import { splitFrontmatter } from './frontmatter'

export interface TextFile {
  bom: boolean
  eol: '\n' | '\r\n'
  frontmatter: string
  body: string
}

export function decodeTextFile(raw: string): TextFile {
  const bom = raw.startsWith('﻿')
  const text = bom ? raw.slice(1) : raw
  const crlf = (text.match(/\r\n/g) ?? []).length
  const lf = (text.match(/\n/g) ?? []).length
  const eol = crlf > 0 && crlf * 2 >= lf ? '\r\n' : '\n'
  const { frontmatter, body } = splitFrontmatter(text.replace(/\r\n/g, '\n'))
  return { bom, eol, frontmatter, body }
}

export function encodeTextFile(file: TextFile): string {
  const text = file.frontmatter + file.body
  return (file.bom ? '﻿' : '') + (file.eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text)
}
