// YAML/TOML front matter is kept verbatim and hidden from the WYSIWYG editor.

export interface SplitDocument {
  frontmatter: string
  body: string
}

const pattern = /^(---|\+\+\+)[ \t]*\r?\n[\s\S]*?\r?\n\1[ \t]*(?:\r?\n|$)/

export function splitFrontmatter(text: string): SplitDocument {
  const m = pattern.exec(text)
  return m ? { frontmatter: m[0], body: text.slice(m[0].length) } : { frontmatter: '', body: text }
}
