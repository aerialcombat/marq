// Path helpers that work for both POSIX and Windows paths in the webview.

export function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}

export function dirName(path: string): string {
  const i = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return i <= 0 ? path.slice(0, i + 1) : path.slice(0, i)
}

export type ResolvedSource = { kind: 'file'; path: string } | { kind: 'url'; url: string }

const windowsAbsolute = /^[a-zA-Z]:[\\/]/
const scheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/

/** Resolve a Markdown link/image target relative to the document's folder. */
export function resolveAgainst(dir: string | null, src: string): ResolvedSource {
  if (windowsAbsolute.test(src)) return { kind: 'file', path: src }
  if (src.startsWith('file://')) return { kind: 'file', path: decodeURIComponent(new URL(src).pathname) }
  if (scheme.test(src) || src.startsWith('//') || src === '') return { kind: 'url', url: src }

  let target: string
  try {
    target = decodeURI(src.split(/[?#]/)[0]!)
  } catch {
    target = src
  }
  if (target.startsWith('/') || target.startsWith('\\')) return { kind: 'file', path: target }
  if (dir === null) return { kind: 'url', url: src }

  const sep = dir.includes('\\') && !dir.includes('/') ? '\\' : '/'
  const parts = dir.split(/[\\/]/)
  for (const part of target.split(/[\\/]/)) {
    if (part === '..') parts.length > 1 && parts.pop()
    else if (part !== '.' && part !== '') parts.push(part)
  }
  return { kind: 'file', path: parts.join(sep) }
}
