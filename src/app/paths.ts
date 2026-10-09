// Path helpers that work for both POSIX and Windows paths in the webview.
// Paths are plain strings from the backend: '/Users/a/doc.md', 'C:\Users\a\doc.md',
// '\\server\share\doc.md'. Each path keeps its own separator style.

const separators = /[\\/]/

/**
 * The root of an absolute path — '/', 'C:\', '\\server\share\', '\\?\C:\' —
 * or '' for a relative path.
 */
function rootOf(path: string): string {
  const match =
    // Verbatim (\\?\C:\, \\?\UNC\server\share\) and UNC (\\server\share\) roots.
    /^\\\\\?\\(?:UNC\\[^\\]+\\[^\\]+|[a-zA-Z]:)\\?/.exec(path) ??
    /^[\\/]{2}[^\\/]+[\\/]+[^\\/]+[\\/]?/.exec(path) ??
    /^[a-zA-Z]:[\\/]?/.exec(path) ??
    /^[\\/]/.exec(path)
  return match?.[0] ?? ''
}

/** A Windows-style root: a drive letter or a network share. */
const isWindowsRoot = (root: string) => root.length > 1

export function baseName(path: string): string {
  return path.split(separators).pop() ?? path
}

/** The containing folder. The folder of a file at a root is the root itself ('/', 'C:\'). */
export function dirName(path: string): string {
  const root = rootOf(path)
  const i = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return i < root.length ? root : path.slice(0, i)
}

export type ResolvedSource = { kind: 'file'; path: string } | { kind: 'url'; url: string }

const scheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/

/** A file:// URL as a local path: file:///C:/a → C:\a, file://server/share/a → \\server\share\a. */
function fromFileUrl(src: string): string {
  const url = new URL(src)
  const path = decodeURIComponent(url.pathname)
  if (url.hostname && url.hostname !== 'localhost') return `\\\\${url.hostname}${path.replace(/\//g, '\\')}`
  if (/^\/[a-zA-Z]:/.test(path)) return path.slice(1).replace(/\//g, '\\')
  return path
}

/** Resolve a Markdown link/image target relative to the document's folder. */
export function resolveAgainst(dir: string | null, src: string): ResolvedSource {
  if (/^[a-zA-Z]:[\\/]/.test(src) || src.startsWith('\\\\')) return { kind: 'file', path: src }
  if (src.startsWith('file://')) return { kind: 'file', path: fromFileUrl(src) }
  if (scheme.test(src) || src.startsWith('//') || src === '') return { kind: 'url', url: src }

  let target: string
  try {
    target = decodeURI(src.split(/[?#]/)[0]!)
  } catch {
    target = src
  }
  const dirRoot = dir === null ? '' : rootOf(dir)
  const rooted = target.startsWith('/') || target.startsWith('\\')
  // '/img/a.png' in a document on C:\ or a network share means that drive's or share's root.
  if (rooted && !isWindowsRoot(dirRoot)) return { kind: 'file', path: target }
  if (dir === null) return { kind: 'url', url: src }

  const sep = dir.includes('\\') ? '\\' : '/'
  const parts = rooted ? [] : dir.slice(dirRoot.length).split(separators).filter(Boolean)
  for (const part of target.split(separators)) {
    // '..' never climbs above the root (or the first segment of a relative folder).
    if (part === '..') parts.length > (dirRoot ? 0 : 1) && parts.pop()
    else if (part !== '.' && part !== '') parts.push(part)
  }
  const prefix = dirRoot === '' || /[\\/]$/.test(dirRoot) ? dirRoot : dirRoot + sep
  return { kind: 'file', path: prefix + parts.join(sep) }
}

const webUrl = /^https?:\/\//i

/**
 * Resolve an image/link target in the document at `docPath`: a local path,
 * or — for a document fetched from the web — a URL, resolved by URL rules.
 */
export function resolveSource(docPath: string | null, src: string): ResolvedSource {
  if (docPath !== null && webUrl.test(docPath) && !scheme.test(src)) {
    try {
      return { kind: 'url', url: new URL(src, docPath).href }
    } catch {
      return { kind: 'url', url: src }
    }
  }
  return resolveAgainst(docPath === null ? null : dirName(docPath), src)
}
