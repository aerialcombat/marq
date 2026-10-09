// Per-device view preferences (theme, zoom). Stored in localStorage, which can
// be unavailable — every access is guarded and defaults apply.

export type ThemePreference = 'system' | 'light' | 'dark'

const KEY = 'folio.preferences'

interface Preferences {
  theme: ThemePreference
  zoom: number
}

const defaults: Preferences = { theme: 'system', zoom: 1 }

export function loadPreferences(): Preferences {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return { ...defaults }
  }
}

export function savePreferences(prefs: Preferences): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    // Preferences are a convenience; failing to persist them is harmless.
  }
}

export function applyTheme(theme: ThemePreference): void {
  if (theme === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
}
