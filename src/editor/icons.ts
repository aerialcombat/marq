// The single place editor icons come from, so swapping the set is one change.
// 24×24 stroke icons drawn in currentColor; colors come from CSS tokens.

import type { CalloutKind } from '../core/callout'

const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`

const callouts: Record<CalloutKind, string> = {
  note: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>'),
  tip: svg('<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'),
  important: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v3"/><path d="M12 13.5h.01"/>'),
  warning: svg('<path d="M10.3 4.2 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 16.5h.01"/>'),
  caution: svg('<path d="M8.2 3h7.6L21 8.2v7.6L15.8 21H8.2L3 15.8V8.2z"/><path d="M12 8v4"/><path d="M12 15.5h.01"/>'),
}

export const icons = {
  callout: (kind: CalloutKind): string => callouts[kind],
  diagram: svg('<rect x="3" y="3" width="7" height="5" rx="1"/><rect x="14" y="16" width="7" height="5" rx="1"/><path d="M6.5 8v4.5a1 1 0 0 0 1 1h9a1 1 0 0 1 1 1V16"/>'),
}
