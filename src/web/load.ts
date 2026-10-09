// Getting Markdown text into the web viewer: remote URLs and local files.
// Bytes are decoded without stripping a BOM so saves stay lossless.

const decoder = () => new TextDecoder('utf-8', { ignoreBOM: true })

/** Turn a link a person is likely to paste into the URL of the raw file. */
export function toRawUrl(input: string): URL {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    throw new LoadError('That doesn’t look like a web address.')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new LoadError('Only http and https addresses can be opened.')
  }
  const parts = url.pathname.split('/').filter(Boolean)
  // github.com/<owner>/<repo>/blob/<ref>/<path> → raw.githubusercontent.com/<owner>/<repo>/<ref>/<path>
  if (url.hostname === 'github.com' && (parts[2] === 'blob' || parts[2] === 'raw') && parts.length > 4) {
    const [owner, repo, , ...rest] = parts
    return new URL(`https://raw.githubusercontent.com/${owner}/${repo}/${rest.join('/')}`)
  }
  // gist.github.com/<user>/<id> → gist.githubusercontent.com/<user>/<id>/raw
  if (url.hostname === 'gist.github.com' && parts.length >= 2 && parts[2] !== 'raw') {
    return new URL(`https://gist.githubusercontent.com/${parts[0]}/${parts[1]}/raw`)
  }
  return url
}

export class LoadError extends Error {}

export interface FetchedDocument {
  /** The URL the text came from (after redirects), used to resolve relative links. */
  url: string
  text: string
}

export async function fetchMarkdown(input: string, fetchImpl: typeof fetch = fetch): Promise<FetchedDocument> {
  const url = toRawUrl(input)
  let response: Response
  try {
    response = await fetchImpl(url.href, { credentials: 'omit', headers: { Accept: 'text/markdown, text/plain, */*' } })
  } catch {
    throw new LoadError(
      `Couldn’t reach ${url.host}. The server may not allow other sites to read its files (CORS), or you may be offline.`
    )
  }
  if (!response.ok) {
    const status = `${response.status}${response.statusText ? ` ${response.statusText}` : ''}`
    throw new LoadError(
      response.status === 404 ? `Nothing was found at that address (404).` : `The server answered ${status}.`
    )
  }
  const type = response.headers.get('content-type') ?? ''
  if (/text\/html|application\/xhtml/i.test(type)) {
    throw new LoadError('That address returned a web page, not a Markdown file. Try the link to the raw file.')
  }
  return { url: response.url || url.href, text: decoder().decode(await response.arrayBuffer()) }
}

const MARKDOWN_NAME = /\.(md|markdown|mdown|mkd|mkdn|mdwn|mdx|txt|text)$/i

/** Whether a dropped or picked file looks like a text document we can open. */
export function isMarkdownFile(file: { name: string; type: string }): boolean {
  return MARKDOWN_NAME.test(file.name) || file.type === 'text/markdown' || file.type === 'text/plain'
}

export async function readLocalFile(file: Blob): Promise<string> {
  return decoder().decode(await file.arrayBuffer())
}

/** A file name for the document at `url`. */
export function nameFromUrl(url: string): string {
  try {
    const last = new URL(url).pathname.split('/').filter(Boolean).pop()
    return last ? decodeURIComponent(last) : 'Untitled.md'
  } catch {
    return 'Untitled.md'
  }
}
