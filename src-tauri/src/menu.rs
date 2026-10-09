//! Native application menu. Item ids are frontend command ids; the frontend's
//! command registry is the single place they are implemented.

use std::path::PathBuf;
use tauri::menu::{Menu, MenuItemBuilder, PredefinedMenuItem, Submenu, SubmenuBuilder};
use tauri::{AppHandle, Runtime};

pub const RECENT_PREFIX: &str = "recent:";

fn item<R: Runtime>(
    app: &AppHandle<R>,
    id: &str,
    label: &str,
    accel: Option<&str>,
) -> tauri::Result<tauri::menu::MenuItem<R>> {
    let mut b = MenuItemBuilder::with_id(id, label);
    if let Some(a) = accel {
        b = b.accelerator(a);
    }
    b.build(app)
}

fn recent_menu<R: Runtime>(app: &AppHandle<R>, recent: &[PathBuf]) -> tauri::Result<Submenu<R>> {
    let mut b = SubmenuBuilder::new(app, "Open Recent");
    for (i, p) in recent.iter().enumerate() {
        let label = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        let parent = p.parent().map(|d| d.display().to_string()).unwrap_or_default();
        b = b.item(&item(app, &format!("{RECENT_PREFIX}{i}"), &format!("{label} — {parent}"), None)?);
    }
    if !recent.is_empty() {
        b = b.separator();
    }
    b.item(&item(app, "file.clearRecent", "Clear Recent", None)?).build()
}

pub fn build<R: Runtime>(app: &AppHandle<R>, recent: &[PathBuf]) -> tauri::Result<Menu<R>> {
    let menu = Menu::new(app)?;

    #[cfg(target_os = "macos")]
    menu.append(
        &SubmenuBuilder::new(app, "Folio")
            .item(&PredefinedMenuItem::about(app, Some("About Folio"), None)?)
            .separator()
            .item(&PredefinedMenuItem::services(app, None)?)
            .separator()
            .item(&PredefinedMenuItem::hide(app, None)?)
            .item(&PredefinedMenuItem::hide_others(app, None)?)
            .item(&PredefinedMenuItem::show_all(app, None)?)
            .separator()
            .item(&item(app, "app.quit", "Quit Folio", Some("CmdOrCtrl+Q"))?)
            .build()?,
    )?;

    let mut file = SubmenuBuilder::new(app, "File")
        .item(&item(app, "file.new", "New", Some("CmdOrCtrl+N"))?)
        .item(&item(app, "file.open", "Open…", Some("CmdOrCtrl+O"))?)
        .item(&recent_menu(app, recent)?)
        .separator()
        .item(&item(app, "file.save", "Save", Some("CmdOrCtrl+S"))?)
        .item(&item(app, "file.saveAs", "Save As…", Some("CmdOrCtrl+Shift+S"))?)
        .separator()
        .item(&item(app, "file.close", "Close Window", Some("CmdOrCtrl+W"))?);
    if !cfg!(target_os = "macos") {
        file = file.separator().item(&item(app, "app.quit", "Exit", Some("CmdOrCtrl+Q"))?);
    }
    menu.append(&file.build()?)?;

    menu.append(
        &SubmenuBuilder::new(app, "Edit")
            .item(&item(app, "edit.undo", "Undo", Some("CmdOrCtrl+Z"))?)
            .item(&item(app, "edit.redo", "Redo", Some("CmdOrCtrl+Shift+Z"))?)
            .separator()
            .item(&PredefinedMenuItem::cut(app, None)?)
            .item(&PredefinedMenuItem::copy(app, None)?)
            .item(&PredefinedMenuItem::paste(app, None)?)
            .item(&PredefinedMenuItem::select_all(app, None)?)
            .build()?,
    )?;

    let mut para = SubmenuBuilder::new(app, "Paragraph");
    for level in 1..=6 {
        para = para.item(&item(
            app,
            &format!("block.heading{level}"),
            &format!("Heading {level}"),
            Some(&format!("CmdOrCtrl+{level}")),
        )?);
    }
    menu.append(
        &para
            .item(&item(app, "block.paragraph", "Paragraph", Some("CmdOrCtrl+0"))?)
            .separator()
            .item(&item(app, "block.table", "Table", Some("CmdOrCtrl+Alt+T"))?)
            .item(&item(app, "block.codeBlock", "Code Fences", Some("CmdOrCtrl+Alt+C"))?)
            .item(&item(app, "block.quote", "Quote", Some("CmdOrCtrl+Alt+Q"))?)
            .separator()
            .item(&item(app, "block.orderedList", "Ordered List", Some("CmdOrCtrl+Alt+O"))?)
            .item(&item(app, "block.bulletList", "Unordered List", Some("CmdOrCtrl+Alt+U"))?)
            .item(&item(app, "block.taskList", "Task List", Some("CmdOrCtrl+Alt+X"))?)
            .separator()
            .item(&item(app, "block.rule", "Horizontal Line", None)?)
            .build()?,
    )?;

    menu.append(
        &SubmenuBuilder::new(app, "Format")
            .item(&item(app, "mark.strong", "Strong", Some("CmdOrCtrl+B"))?)
            .item(&item(app, "mark.emphasis", "Emphasis", Some("CmdOrCtrl+I"))?)
            .item(&item(app, "mark.code", "Code", Some("CmdOrCtrl+Shift+`"))?)
            .item(&item(app, "mark.strike", "Strikethrough", Some("CmdOrCtrl+Shift+X"))?)
            .item(&item(app, "mark.link", "Hyperlink", Some("CmdOrCtrl+K"))?)
            .build()?,
    )?;

    menu.append(
        &SubmenuBuilder::new(app, "View")
            .item(&item(app, "view.sourceMode", "Source Code Mode", Some("CmdOrCtrl+/"))?)
            .separator()
            .item(&item(app, "view.themeSystem", "Theme: Match System", None)?)
            .item(&item(app, "view.themeLight", "Theme: Light", None)?)
            .item(&item(app, "view.themeDark", "Theme: Dark", None)?)
            .separator()
            .item(&item(app, "view.zoomIn", "Zoom In", Some("CmdOrCtrl+="))?)
            .item(&item(app, "view.zoomOut", "Zoom Out", Some("CmdOrCtrl+-"))?)
            .item(&item(app, "view.zoomReset", "Actual Size", Some("CmdOrCtrl+Shift+0"))?)
            .build()?,
    )?;

    #[cfg(target_os = "macos")]
    menu.append(
        &SubmenuBuilder::new(app, "Window")
            .item(&PredefinedMenuItem::minimize(app, None)?)
            .item(&PredefinedMenuItem::maximize(app, Some("Zoom"))?)
            .item(&PredefinedMenuItem::fullscreen(app, None)?)
            .build()?,
    )?;

    Ok(menu)
}
