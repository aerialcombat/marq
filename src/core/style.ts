// Detect a document's Markdown conventions so regenerated blocks match the
// author's style instead of the serializer's defaults.

import type { Options } from 'remark-stringify'

export interface MarkdownStyle extends Options {
  bullet: '-' | '*' | '+'
  emphasis: '*' | '_'
  strong: '*' | '_'
  fence: '`' | '~'
  rule: '-' | '*' | '_'
  listItemIndent: 'one'
}

export const defaultStyle: MarkdownStyle = {
  bullet: '-',
  emphasis: '*',
  strong: '*',
  fence: '`',
  rule: '-',
  listItemIndent: 'one',
}

function majority<T extends string>(counts: Record<T, number>, fallback: T): T {
  let best = fallback
  for (const k of Object.keys(counts) as T[]) if (counts[k] > counts[best]) best = k
  return best
}

export function detectStyle(source: string): MarkdownStyle {
  // Ignore fenced code so its contents don't skew detection.
  const fences = { '`': 0, '~': 0 }
  const prose: string[] = []
  let fence: string | null = null
  for (const line of source.split('\n')) {
    const m = /^ {0,3}(`{3,}|~{3,})/.exec(line)
    if (m) {
      if (fence === null) {
        fence = m[1]!
        fences[fence[0] as '`' | '~']++
      } else if (m[1]![0] === fence[0] && m[1]!.length >= fence.length) fence = null
      continue
    }
    if (fence === null) prose.push(line)
  }
  const text = prose.join('\n').replace(/`[^`\n]*`/g, '')

  const bullets = { '-': 0, '*': 0, '+': 0 }
  for (const m of text.matchAll(/^ *([-*+]) +(?!\1 *\1)/gm)) bullets[m[1] as '-' | '*' | '+']++
  const rules = { '-': 0, '*': 0, _: 0 }
  for (const m of text.matchAll(/^ {0,3}([-*_])(?: *\1){2,} *$/gm)) rules[m[1] as '-' | '*' | '_']++
  const strong = {
    '*': (text.match(/\*\*[^*\s]/g) ?? []).length,
    _: (text.match(/__[^_\s]/g) ?? []).length,
  }
  const emphasis = {
    '*': (text.match(/(?<![*\w])\*[^*\s][^*\n]*\*(?!\*)/g) ?? []).length,
    _: (text.match(/(?<![_\w])_[^_\s][^_\n]*_(?![_\w])/g) ?? []).length,
  }

  return {
    ...defaultStyle,
    bullet: majority(bullets, defaultStyle.bullet),
    rule: majority(rules, defaultStyle.rule),
    strong: majority(strong, defaultStyle.strong),
    emphasis: majority(emphasis, defaultStyle.emphasis),
    fence: majority(fences, defaultStyle.fence),
  }
}
