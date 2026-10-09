// Naming for images pasted or dropped into a document. They are stored in an
// `assets/` folder next to the document (the backend adds `-2`, `-3`, … if a
// name is taken) and referenced by a relative path.

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'image/tiff': 'tiff',
  'image/heic': 'heic',
}
const IMAGE_EXTENSIONS = new Set([...Object.values(EXTENSIONS), 'jpeg', 'tif', 'ico'])

const extensionOf = (name: string) => /\.([A-Za-z0-9]+)$/.exec(name)?.[1]?.toLowerCase() ?? ''

/** True for a MIME type or a file name that is an image Marq can store. */
export function isImage(file: { name?: string; type?: string }): boolean {
  if (file.type) return file.type in EXTENSIONS
  return IMAGE_EXTENSIONS.has(extensionOf(file.name ?? ''))
}

const pad = (n: number) => String(n).padStart(2, '0')

/** `20261010-153012` in local time. */
export function timestamp(now: Date): string {
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  )
}

/**
 * A readable, URL-safe file name for an image. Files with a real name (dropped
 * from the file manager) keep it, tidied; clipboard images (`image.png`, or no
 * name) become `image-20261010-153012.png`.
 */
export function assetName(file: { name?: string; type?: string }, now: Date): string {
  const ext = EXTENSIONS[file.type ?? ''] ?? (extensionOf(file.name ?? '') || 'png')
  const stem = (file.name ?? '')
    .replace(/\.[^.]*$/, '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 80)
  const generic = stem === '' || /^(image|blob|untitled|clipboard|pasted.*)$/i.test(stem)
  return `${generic ? `image-${timestamp(now)}` : stem}.${ext}`
}
