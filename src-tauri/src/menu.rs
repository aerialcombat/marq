//! Native application menu. Item ids are frontend command ids; the frontend's
//! command registry is the single place they are implemented.
//!
//! macOS shows one menu bar for the app; Windows and Linux show this menu
//! inside every window. Labels use `&` mnemonics (Alt+F opens File on
//! Windows; muda strips them on macOS), so literal `&` must be written `&&`.

use std::path::PathBuf;
use tauri::menu::{AboutMetadata, Menu, MenuItemBuilder, PredefinedMenuItem, Submenu, SubmenuBuilder};
use tauri::{AppHandle, Runtime};

pub const RECENT_PREFIX: &str = "recent:";

const MAC: bool = cfg!(target_os = "macos");

/// The macOS shortcut there, `other` elsewhere. Ctrl+Alt+<letter> is avoided
/// off macOS: on many European Windows layouts it is AltGr, which types
/// characters such as `@` (Ctrl+Alt+Q on German keyboards).
fn shortcut<'a>(mac: &'a str, other: Option<&'a str>) -> Option<&'a str> {
    if MAC { Some(mac) } else { other }
}

/// Menu text for an Open Recent entry: "name — folder", with `&` escaped.
pub fn recent_label(path: &std::path::Path) -> String {
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let parent = path.parent().map(|d| d.display().to_string()).unwrap_or_default();
    format!("{name} — {parent}").replace('&', "&&")
}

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
    let mut b = SubmenuBuilder::new(app, "Open &Recent");
    for (i, p) in recent.iter().enumerate() {
        b = b.item(&item(app, &format!("{RECENT_PREFIX}{i}"), &recent_label(p), None)?);
    }
    if !recent.is_empty() {
        b = b.separator();
    }
    b.item(&item(app, "file.clearRecent", "&Clear Recent", None)?).build()
}

pub fn build<R: Runtime>(app: &AppHandle<R>, recent: &[PathBuf]) -> tauri::Result<Menu<R>> {
    let menu = Menu::new(app)?;

    #[cfg(target_os = "macos")]
    menu.append(
        &SubmenuBuilder::new(app, "Marq")
            .item(&PredefinedMenuItem::about(app, Some("About Marq"), None)?)
            .separator()
            .item(&PredefinedMenuItem::services(app, None)?)
            .separator()
            .item(&PredefinedMenuItem::hide(app, None)?)
            .item(&PredefinedMenuItem::hide_others(app, None)?)
            .item(&PredefinedMenuItem::show_all(app, None)?)
            .separator()
            .item(&item(app, "app.quit", "Quit Marq", Some("CmdOrCtrl+Q"))?)
            .build()?,
    )?;

    let mut file = SubmenuBuilder::new(app, "&File")
        .item(&item(app, "file.new", "&New", Some("CmdOrCtrl+N"))?)
        .item(&item(app, "file.open", "&Open…", Some("CmdOrCtrl+O"))?)
        .item(&recent_menu(app, recent)?)
        .separator()
        .item(&item(app, "file.save", "&Save", Some("CmdOrCtrl+S"))?)
        .item(&item(app, "file.saveAs", "Save &As…", Some("CmdOrCtrl+Shift+S"))?)
        .separator()
        .item(&item(app, "file.close", "&Close Window", Some("CmdOrCtrl+W"))?);
    if !MAC {
        // Windows convention is Alt+F4 (handled by the OS); Linux uses Ctrl+Q.
        let exit = if cfg!(windows) { None } else { Some("Ctrl+Q") };
        file = file.separator().item(&item(app, "app.quit", "E&xit", exit)?);
    }
    menu.append(&file.build()?)?;

    menu.append(
        &SubmenuBuilder::new(app, "&Edit")
            .item(&item(app, "edit.undo", "&Undo", Some("CmdOrCtrl+Z"))?)
            .item(&item(app, "edit.redo", "&Redo", shortcut("Cmd+Shift+Z", Some("Ctrl+Y")))?)
            .separator()
            .item(&PredefinedMenuItem::cut(app, None)?)
            .item(&PredefinedMenuItem::copy(app, None)?)
            .item(&PredefinedMenuItem::paste(app, None)?)
            .item(&PredefinedMenuItem::select_all(app, None)?)
            .build()?,
    )?;

    let mut para = SubmenuBuilder::new(app, "&Paragraph");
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
            // Off macOS these follow Typora's Windows shortcuts.
            .item(&item(app, "block.table", "Table", shortcut("Cmd+Alt+T", Some("Ctrl+T")))?)
            .item(&item(app, "block.codeBlock", "Code Fences", shortcut("Cmd+Alt+C", Some("Ctrl+Shift+K")))?)
            .item(&item(app, "block.quote", "Quote", shortcut("Cmd+Alt+Q", Some("Ctrl+Shift+Q")))?)
            .separator()
            .item(&item(app, "block.orderedList", "Ordered List", shortcut("Cmd+Alt+O", Some("Ctrl+Shift+[")))?)
            .item(&item(app, "block.bulletList", "Unordered List", shortcut("Cmd+Alt+U", Some("Ctrl+Shift+]")))?)
            .item(&item(app, "block.taskList", "Task List", shortcut("Cmd+Alt+X", None))?)
            .separator()
            .item(&item(app, "block.rule", "Horizontal Line", None)?)
            .build()?,
    )?;

    menu.append(
        &SubmenuBuilder::new(app, "F&ormat")
            .item(&item(app, "mark.strong", "Strong", Some("CmdOrCtrl+B"))?)
            .item(&item(app, "mark.emphasis", "Emphasis", Some("CmdOrCtrl+I"))?)
            .item(&item(app, "mark.code", "Code", Some("CmdOrCtrl+Shift+`"))?)
            .item(&item(app, "mark.strike", "Strikethrough", Some("CmdOrCtrl+Shift+X"))?)
            .item(&item(app, "mark.link", "Hyperlink", Some("CmdOrCtrl+K"))?)
            .build()?,
    )?;

    menu.append(
        &SubmenuBuilder::new(app, "&View")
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

    if !MAC {
        // macOS fills the About panel from the bundle; elsewhere it needs the metadata.
        let info = app.package_info();
        let about = AboutMetadata {
            name: Some(info.name.clone()),
            version: Some(info.version.to_string()),
            comments: Some("A fluid WYSIWYG Markdown editor".into()),
            icon: app.default_window_icon().cloned(),
            ..Default::default()
        };
        menu.append(
            &SubmenuBuilder::new(app, "&Help")
                .item(&PredefinedMenuItem::about(app, Some("&About Marq"), Some(about))?)
                .build()?,
        )?;
    }

    Ok(menu)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn recent_labels_escape_mnemonics() {
        assert_eq!(recent_label(Path::new("/docs/R&D notes.md")), "R&&D notes.md — /docs");
        assert_eq!(recent_label(Path::new("/a & b/x.md")), "x.md — /a && b");
    }

    #[test]
    fn shortcuts_avoid_ctrl_alt_off_macos() {
        assert_eq!(shortcut("Cmd+Alt+T", Some("Ctrl+T")), Some(if MAC { "Cmd+Alt+T" } else { "Ctrl+T" }));
        assert_eq!(shortcut("Cmd+Alt+X", None), if MAC { Some("Cmd+Alt+X") } else { None });
    }
}
