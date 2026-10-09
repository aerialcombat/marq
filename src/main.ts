import '@milkdown/crepe/theme/common/style.css'
import './ui/tokens.css'
import './ui/app.css'
import './ui/document.css'

import { DocumentSession } from './app/session'
import { type ThemePreference, applyTheme, loadPreferences, savePreferences } from './app/preferences'
import { tauriHost as host } from './platform/host'

const ZOOM_STEPS = [0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]

async function boot() {
  const prefs = loadPreferences()
  applyTheme(prefs.theme)
  void host.setZoom(prefs.zoom)

  const session = new DocumentSession(host, document.getElementById('editor')!)

  const openPath = async (path: string) => {
    if (session.isPristine) await session.open(path)
    else await host.openInNewWindow(path)
  }

  const setTheme = (theme: ThemePreference) => {
    prefs.theme = theme
    applyTheme(theme)
    savePreferences(prefs)
  }
  const zoomBy = (direction: -1 | 0 | 1) => {
    const i = ZOOM_STEPS.indexOf(prefs.zoom)
    const current = i === -1 ? ZOOM_STEPS.indexOf(1) : i
    const next = direction === 0 ? 1 : ZOOM_STEPS[Math.min(Math.max(current + direction, 0), ZOOM_STEPS.length - 1)]!
    prefs.zoom = next
    savePreferences(prefs)
    void host.setZoom(next)
  }

  const appCommands: Record<string, () => unknown> = {
    'file.save': () => session.save(),
    'file.saveAs': () => session.saveAs(),
    'file.close': () => host.close(),
    'view.sourceMode': () => session.toggleSourceMode(),
    'view.themeSystem': () => setTheme('system'),
    'view.themeLight': () => setTheme('light'),
    'view.themeDark': () => setTheme('dark'),
    'view.zoomIn': () => zoomBy(1),
    'view.zoomOut': () => zoomBy(-1),
    'view.zoomReset': () => zoomBy(0),
  }

  host.onMenu((id) => {
    const command = appCommands[id]
    if (command) void command()
    else session.runEditorCommand(id)
  })
  host.onOpenPath((path) => void openPath(path))
  host.onCloseRequested(() => session.confirmClose())
  host.onFileDrop?.((paths, at) => void session.dropFiles(paths, at))

  const initial = await host.windowReady()
  if (initial) await session.open(initial)
  else await session.newDocument()
}

void boot()
