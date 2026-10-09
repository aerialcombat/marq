mod files;
mod menu;
mod paths;

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};

use tauri::{
    AppHandle, Emitter, Manager, RunEvent, Runtime, State, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_dialog::DialogExt;

const MAX_RECENT: usize = 12;
const MARKDOWN_EXTENSIONS: &[&str] = &["md", "markdown", "mdown", "mkd", "mdx", "txt"];

#[derive(Default)]
struct AppState {
    recent: Mutex<Vec<PathBuf>>,
    /// Document path shown by each window, by window label.
    paths: Mutex<HashMap<String, PathBuf>>,
    /// Paths waiting for a window whose frontend has not booted yet.
    pending: Mutex<HashMap<String, PathBuf>>,
    ready: Mutex<HashSet<String>>,
    next_window: AtomicU32,
    quitting: AtomicBool,
}

// ---------------------------------------------------------------- windows

fn new_window<R: Runtime>(app: &AppHandle<R>, path: Option<PathBuf>) -> tauri::Result<()> {
    let state = app.state::<AppState>();
    let label = format!("doc-{}", state.next_window.fetch_add(1, Ordering::Relaxed));
    if let Some(p) = path {
        state.pending.lock().unwrap().insert(label.clone(), p);
    }
    WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
        .title("Untitled")
        .inner_size(920.0, 1000.0)
        .min_inner_size(420.0, 320.0)
        .build()?;
    Ok(())
}

fn focused_window<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    let windows = app.webview_windows();
    windows
        .values()
        .find(|w| w.is_focused().unwrap_or(false))
        .or_else(|| windows.values().next())
        .cloned()
}

/// The window already showing `path`, if any.
fn window_showing<R: Runtime>(app: &AppHandle<R>, path: &Path) -> Option<WebviewWindow<R>> {
    let state = app.state::<AppState>();
    let label = state
        .paths
        .lock()
        .unwrap()
        .iter()
        .find(|(_, p)| paths::same_file(p, path))
        .map(|(label, _)| label.clone());
    label.and_then(|l| app.get_webview_window(&l))
}

fn bring_to_front<R: Runtime>(w: &WebviewWindow<R>) {
    let _ = w.unminimize();
    let _ = w.set_focus();
}

/// Show `path`: focus the window that already has it, offer it to the focused
/// window (which loads it in place if it is an untouched blank document), or
/// open a new window.
fn route_open<R: Runtime>(app: &AppHandle<R>, path: PathBuf) {
    let path = paths::normalize(&path);
    if let Some(w) = window_showing(app, &path) {
        bring_to_front(&w);
        return;
    }
    let state = app.state::<AppState>();
    match focused_window(app) {
        Some(w) if state.ready.lock().unwrap().contains(w.label()) => {
            bring_to_front(&w);
            let _ = app.emit_to(w.label(), "open-path", path.to_string_lossy());
        }
        Some(w) => {
            state.pending.lock().unwrap().insert(w.label().to_string(), path);
        }
        None => {
            let _ = new_window(app, Some(path));
        }
    }
}

/// Open several files at once (Finder, Explorer, a second launch): the first
/// is routed like any open, the rest get their own windows — offering them all
/// to one blank window would make them replace each other.
fn open_paths<R: Runtime>(app: &AppHandle<R>, paths: Vec<PathBuf>) {
    let mut paths = paths.into_iter();
    if let Some(first) = paths.next() {
        route_open(app, first);
    }
    for p in paths {
        let _ = open_in_own_window(app, p);
    }
}

/// A new window for `path`, unless a window already shows it.
fn open_in_own_window<R: Runtime>(app: &AppHandle<R>, path: PathBuf) -> tauri::Result<()> {
    let path = paths::normalize(&path);
    match window_showing(app, &path) {
        Some(w) => {
            bring_to_front(&w);
            Ok(())
        }
        None => new_window(app, Some(path)),
    }
}

// ---------------------------------------------------------------- quitting

/// Quit closes windows one at a time, so each unsaved-changes prompt appears
/// in front, alone; the next window closes when the previous is destroyed.
/// Cancelling any prompt (`cancel_quit`) stops the chain. Once the last window
/// is gone the run loop exits (see `RunEvent::ExitRequested`).
fn quit<R: Runtime>(app: &AppHandle<R>) {
    app.state::<AppState>().quitting.store(true, Ordering::SeqCst);
    if !close_next_for_quit(app, None) {
        app.exit(0);
    }
}

/// Close one remaining window (preferring the focused one), skipping
/// `closing`, which is already on its way out. Returns false if none remain.
fn close_next_for_quit<R: Runtime>(app: &AppHandle<R>, closing: Option<&str>) -> bool {
    let next = focused_window(app)
        .filter(|w| Some(w.label()) != closing)
        .or_else(|| app.webview_windows().into_values().find(|w| Some(w.label()) != closing));
    match next {
        Some(w) => {
            bring_to_front(&w);
            let _ = w.close();
            true
        }
        None => false,
    }
}

// ---------------------------------------------------------------- recent files

fn recent_store<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("recent.json"))
}

fn load_recent<R: Runtime>(app: &AppHandle<R>) -> Vec<PathBuf> {
    recent_store(app)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str::<Vec<PathBuf>>(&s).ok())
        .unwrap_or_default()
        .into_iter()
        .filter(|p| p.exists())
        .collect()
}

fn set_recent<R: Runtime>(app: &AppHandle<R>, recent: Vec<PathBuf>) {
    if let Some(store) = recent_store(app) {
        let _ = std::fs::create_dir_all(store.parent().unwrap_or(Path::new(".")));
        let _ = std::fs::write(store, serde_json::to_string(&recent).unwrap_or_default());
    }
    if let Ok(m) = menu::build(app, &recent) {
        let _ = app.set_menu(m);
    }
    *app.state::<AppState>().recent.lock().unwrap() = recent;
}

// ---------------------------------------------------------------- commands

#[tauri::command]
fn read_text_file(path: PathBuf) -> Result<String, String> {
    files::read_text(&path)
}

#[tauri::command]
fn write_text_file(path: PathBuf, contents: String) -> Result<(), String> {
    files::write_text_atomic(&path, &contents)
}

/// Save image bytes (the raw request body) into the document's assets folder.
/// Headers `marq-doc` and `marq-name` carry the percent-encoded document path
/// and file name. Returns the relative path written.
#[tauri::command]
fn write_asset(request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected image bytes.".into());
    };
    let header = |key: &str| {
        request
            .headers()
            .get(key)
            .and_then(|v| v.to_str().ok())
            .and_then(files::percent_decode)
            .ok_or_else(|| format!("Missing {key}."))
    };
    files::write_asset(Path::new(&header("marq-doc")?), &header("marq-name")?, bytes)
}

/// Copy a file (dropped from the file manager) into the document's assets folder.
#[tauri::command]
fn copy_asset(doc_path: PathBuf, name: String, source: PathBuf) -> Result<String, String> {
    files::copy_asset(&doc_path, &name, &source)
}

/// Called once by each window's frontend on boot; returns the file it should open.
#[tauri::command]
fn window_ready(window: WebviewWindow, state: State<AppState>) -> Option<PathBuf> {
    state.ready.lock().unwrap().insert(window.label().to_string());
    state.pending.lock().unwrap().remove(window.label())
}

#[tauri::command]
fn set_document_path<R: Runtime>(app: AppHandle<R>, window: WebviewWindow<R>, path: PathBuf) {
    let path = paths::normalize(&path);
    let state = app.state::<AppState>();
    state.paths.lock().unwrap().insert(window.label().to_string(), path.clone());
    let mut recent = state.recent.lock().unwrap().clone();
    recent.retain(|p| !paths::same_file(p, &path));
    recent.insert(0, path);
    recent.truncate(MAX_RECENT);
    set_recent(&app, recent);
}

#[tauri::command]
fn open_in_new_window<R: Runtime>(app: AppHandle<R>, path: Option<PathBuf>) -> Result<(), String> {
    // Never route back to the caller: always a new window unless already open.
    match path {
        Some(p) => open_in_own_window(&app, p),
        None => new_window(&app, None),
    }
    .map_err(|e| e.to_string())
}

/// A window refused to close (the user kept unsaved changes): abandon quitting.
#[tauri::command]
fn cancel_quit(state: State<AppState>) {
    state.quitting.store(false, Ordering::SeqCst);
}

// ---------------------------------------------------------------- menu

fn on_menu<R: Runtime>(app: &AppHandle<R>, id: &str) {
    match id {
        "file.new" => {
            let _ = new_window(app, None);
        }
        "file.open" => {
            let handle = app.clone();
            let mut dialog = app.dialog().file().add_filter("Markdown", MARKDOWN_EXTENSIONS);
            if let Some(w) = focused_window(app) {
                dialog = dialog.set_parent(&w);
            }
            dialog.pick_file(move |picked| {
                if let Some(path) = picked.and_then(|p| p.into_path().ok()) {
                    route_open(&handle, path);
                }
            });
        }
        "file.clearRecent" => set_recent(app, Vec::new()),
        "app.quit" => quit(app),
        _ if id.starts_with(menu::RECENT_PREFIX) => {
            let index: usize = id[menu::RECENT_PREFIX.len()..].parse().unwrap_or(usize::MAX);
            let path = app.state::<AppState>().recent.lock().unwrap().get(index).cloned();
            if let Some(p) = path {
                route_open(app, p);
            }
        }
        _ => {
            if let Some(w) = focused_window(app) {
                let _ = app.emit_to(w.label(), "menu", id);
            }
        }
    }
}

// ---------------------------------------------------------------- entry

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // Must be the first plugin. A second launch (double-click in Explorer,
    // "Open with", `marq file.md`) exits and hands its arguments to us.
    #[cfg(any(target_os = "windows", target_os = "linux"))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
        let files = paths::from_args(argv.into_iter().skip(1).map(Into::into), Path::new(&cwd));
        if files.is_empty() {
            let _ = new_window(app, None);
        }
        open_paths(app, files);
    }));
    builder
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            read_text_file,
            write_text_file,
            write_asset,
            copy_asset,
            window_ready,
            set_document_path,
            open_in_new_window,
            cancel_quit
        ])
        .setup(|app| {
            let handle = app.handle();
            set_recent(handle, load_recent(handle));
            handle.on_menu_event(|app, event| on_menu(app, event.id().as_ref()));
            // Windows and Linux pass launched files as arguments; macOS uses RunEvent::Opened.
            let cwd = std::env::current_dir().unwrap_or_default();
            let files = paths::from_args(std::env::args_os().skip(1), &cwd);
            if files.is_empty() {
                new_window(handle, None)?;
            }
            for p in files {
                new_window(handle, Some(p))?;
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::Destroyed = event {
                let state = window.state::<AppState>();
                state.paths.lock().unwrap().remove(window.label());
                state.ready.lock().unwrap().remove(window.label());
                state.pending.lock().unwrap().remove(window.label());
                if state.quitting.load(Ordering::SeqCst) {
                    close_next_for_quit(window.app_handle(), Some(window.label()));
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building Marq")
        .run(|app, event| match event {
            // macOS convention: the app stays running with no windows open.
            // Windows and Linux: closing the last window quits.
            RunEvent::ExitRequested { api, code: None, .. }
                if cfg!(target_os = "macos")
                    && !app.state::<AppState>().quitting.load(Ordering::SeqCst) =>
            {
                api.prevent_exit();
            }
            #[cfg(target_os = "macos")]
            RunEvent::Reopen { has_visible_windows: false, .. } => {
                let _ = new_window(app, None);
            }
            #[cfg(any(target_os = "macos", target_os = "ios"))]
            RunEvent::Opened { urls } => {
                open_paths(app, urls.into_iter().filter_map(|u| u.to_file_path().ok()).collect());
            }
            _ => {}
        });
}
