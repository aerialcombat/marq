//! Document file I/O. Writes are atomic: a crash mid-save never leaves a
//! truncated document behind.

use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::thread::sleep;
use std::time::Duration;

fn resolve(path: &Path) -> PathBuf {
    // Write through symlinks to their target instead of replacing the link.
    dunce::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

pub fn read_text(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| format!("Could not read {}: {e}", path.display()))?;
    String::from_utf8(bytes).map_err(|e| {
        let bytes = e.as_bytes();
        // Windows tools (Notepad's "Unicode", PowerShell 5 redirection) write UTF-16.
        let encoding = if bytes.starts_with(&[0xFF, 0xFE]) || bytes.starts_with(&[0xFE, 0xFF]) {
            "UTF-16 text"
        } else {
            "not UTF-8 text"
        };
        format!("{} is {encoding}. Marq opens UTF-8 files only.", path.display())
    })
}

pub fn write_text_atomic(path: &Path, contents: &str) -> Result<(), String> {
    let target = resolve(path);
    let dir = target.parent().ok_or("Invalid file path.")?;
    let name = target.file_name().ok_or("Invalid file path.")?.to_string_lossy();
    let tmp = dir.join(format!(".{name}.marq-save"));

    let existing = fs::metadata(&target).ok();
    // Renaming over a read-only file would succeed on macOS/Linux (it is the
    // folder that is written) and fail on Windows; refuse on every platform.
    if existing.as_ref().is_some_and(|m| m.permissions().readonly()) {
        return Err(format!("Could not save {}: the file is read-only.", target.display()));
    }

    let result = (|| -> io::Result<()> {
        let mut file = File::create(&tmp)?;
        file.write_all(contents.as_bytes())?;
        file.sync_all()?;
        drop(file);
        if let Some(meta) = &existing {
            fs::set_permissions(&tmp, meta.permissions())?;
        }
        // Windows refuses to replace a file another process holds open without
        // FILE_SHARE_DELETE; virus scanners, indexers and sync clients do so
        // briefly, so retry for about a second before giving up.
        with_retries(8, Duration::from_millis(25), || fs::rename(&tmp, &target), is_transient_lock)
    })();

    result.map_err(|e| {
        let _ = fs::remove_file(&tmp);
        // ERROR_SHARING_VIOLATION, ERROR_LOCK_VIOLATION
        if cfg!(windows) && matches!(e.raw_os_error(), Some(32 | 33)) {
            format!("Could not save {}: the file is in use by another program.", target.display())
        } else {
            format!("Could not save {}: {e}", target.display())
        }
    })
}

/// Run `op` up to `attempts` times while it fails with a retryable error,
/// doubling `delay` after each failure.
fn with_retries<T>(
    attempts: u32,
    mut delay: Duration,
    mut op: impl FnMut() -> io::Result<T>,
    retryable: impl Fn(&io::Error) -> bool,
) -> io::Result<T> {
    let mut left = attempts.max(1);
    loop {
        match op() {
            Err(e) if left > 1 && retryable(&e) => {
                left -= 1;
                sleep(delay);
                delay = (delay * 2).min(Duration::from_millis(250));
            }
            result => return result,
        }
    }
}

/// A Windows sharing/lock violation or access-denied from a handle another
/// process holds open. Never true elsewhere: on Unix a rename cannot be
/// blocked by open handles, and real permission errors must not be retried.
fn is_transient_lock(e: &io::Error) -> bool {
    // ERROR_ACCESS_DENIED, ERROR_SHARING_VIOLATION, ERROR_LOCK_VIOLATION
    cfg!(windows) && matches!(e.raw_os_error(), Some(5 | 32 | 33))
}

// ---------------------------------------------------------------- assets

/// Folder, next to the document, that pasted and dropped images go into.
pub const ASSETS_DIR: &str = "assets";

/// A bare file name: no separators, no traversal, not hidden, nothing a
/// filesystem would reinterpret (Windows streams and reserved characters).
fn valid_asset_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 200
        && !name.starts_with('.')
        && !name.ends_with(['.', ' '])
        && !name.chars().any(|c| c.is_control() || matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
}

/// `name`, then `stem-2.ext`, `stem-3.ext`, …
fn candidate(name: &str, n: u32) -> String {
    if n == 1 {
        return name.to_string();
    }
    match name.rfind('.') {
        Some(dot) if dot > 0 => format!("{}-{n}{}", &name[..dot], &name[dot..]),
        _ => format!("{name}-{n}"),
    }
}

/// Write `bytes` as `assets/<name>` inside the folder of `doc_path`, never
/// overwriting an existing file (a numeric suffix is added instead). The write
/// is atomic and can never land outside the document's folder. Returns the
/// path written, relative to the document, with `/` separators.
pub fn write_asset(doc_path: &Path, name: &str, bytes: &[u8]) -> Result<String, String> {
    if !valid_asset_name(name) {
        return Err(format!("Invalid image file name “{name}”."));
    }
    // The folder the document was opened from: relative image paths resolve there.
    let doc_dir = doc_path
        .parent()
        .and_then(|d| dunce::canonicalize(d).ok())
        .ok_or("Save the document before adding images.")?;
    let assets = doc_dir.join(ASSETS_DIR);
    fs::create_dir_all(&assets).map_err(|e| format!("Could not create {}: {e}", assets.display()))?;
    // `assets` may be a symlink; wherever it points must still be inside the folder.
    let assets = dunce::canonicalize(&assets).map_err(|e| format!("Could not open {}: {e}", assets.display()))?;
    if !assets.starts_with(&doc_dir) || !assets.is_dir() {
        return Err(format!("{} must be a folder inside {}.", ASSETS_DIR, doc_dir.display()));
    }

    let tmp = assets.join(format!(".{name}.marq-save"));
    let written = (|| -> std::io::Result<Option<String>> {
        let mut file = File::create(&tmp)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        for n in 1..=9999 {
            let file_name = candidate(name, n);
            let target = assets.join(&file_name);
            // A hard link publishes the complete file atomically and fails if
            // the name is taken, so an existing file is never replaced.
            match fs::hard_link(&tmp, &target) {
                Ok(()) => return Ok(Some(file_name)),
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
                // Filesystems without hard links (FAT, some network shares).
                Err(_) if !target.exists() => {
                    fs::rename(&tmp, &target)?;
                    return Ok(Some(file_name));
                }
                Err(_) => continue,
            }
        }
        Ok(None)
    })();
    let _ = fs::remove_file(&tmp);
    match written {
        Ok(Some(file_name)) => Ok(format!("{ASSETS_DIR}/{file_name}")),
        Ok(None) => Err(format!("Too many files named like {name} in {}.", assets.display())),
        Err(e) => Err(format!("Could not save image {name}: {e}")),
    }
}

/// Copy the file at `source` (e.g. dropped from the file manager) into the
/// document's assets folder as `name`. See [`write_asset`].
pub fn copy_asset(doc_path: &Path, name: &str, source: &Path) -> Result<String, String> {
    let bytes = fs::read(source).map_err(|e| format!("Could not read {}: {e}", source.display()))?;
    write_asset(doc_path, name, &bytes)
}

/// Decode `%XX` escapes (as produced by `encodeURIComponent`) into UTF-8 text.
pub fn percent_decode(s: &str) -> Option<String> {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = std::str::from_utf8(bytes.get(i + 1..i + 3)?).ok()?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    #[test]
    fn asset_goes_into_assets_folder_without_overwriting() {
        let dir = tempfile::tempdir().unwrap();
        let doc = dir.path().join("notes.md");
        fs::write(&doc, "# hi").unwrap();
        assert_eq!(write_asset(&doc, "image-1.png", b"one").unwrap(), "assets/image-1.png");
        assert_eq!(write_asset(&doc, "image-1.png", b"two").unwrap(), "assets/image-1-2.png");
        assert_eq!(write_asset(&doc, "image-1.png", b"three").unwrap(), "assets/image-1-3.png");
        assert_eq!(fs::read(dir.path().join("assets/image-1.png")).unwrap(), b"one");
        assert_eq!(fs::read(dir.path().join("assets/image-1-2.png")).unwrap(), b"two");
        // No temporary files left behind.
        assert_eq!(fs::read_dir(dir.path().join("assets")).unwrap().count(), 3);
    }

    #[test]
    fn asset_names_cannot_escape_the_folder() {
        let dir = tempfile::tempdir().unwrap();
        let doc = dir.path().join("notes.md");
        fs::write(&doc, "").unwrap();
        for bad in ["../evil.png", "..", ".", "", "a/b.png", "a\\b.png", "/etc/passwd", "C:x.png", ".hidden.png", "x.png\0", "trail.png."] {
            assert!(write_asset(&doc, bad, b"x").is_err(), "{bad:?} must be rejected");
        }
        assert!(!dir.path().join("evil.png").exists());
        assert!(fs::read_dir(dir.path()).unwrap().count() <= 2);
    }

    #[cfg(unix)]
    #[test]
    fn assets_symlink_pointing_outside_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        let outside = tempfile::tempdir().unwrap();
        let doc = dir.path().join("notes.md");
        fs::write(&doc, "").unwrap();
        std::os::unix::fs::symlink(outside.path(), dir.path().join("assets")).unwrap();
        assert!(write_asset(&doc, "a.png", b"x").is_err());
        assert_eq!(fs::read_dir(outside.path()).unwrap().count(), 0);
    }

    #[test]
    fn asset_names_keep_unicode_and_get_suffixes() {
        assert!(valid_asset_name("스크린샷 1.png"));
        assert_eq!(candidate("a.tar.gz", 2), "a.tar-2.gz");
        assert_eq!(candidate("noext", 3), "noext-3");
    }

    #[test]
    fn copy_asset_copies_bytes() {
        let dir = tempfile::tempdir().unwrap();
        let doc = dir.path().join("notes.md");
        let src = dir.path().join("photo.jpg");
        fs::write(&src, [0xff, 0xd8, 0x00]).unwrap();
        assert_eq!(copy_asset(&doc, "photo.jpg", &src).unwrap(), "assets/photo.jpg");
        assert_eq!(fs::read(dir.path().join("assets/photo.jpg")).unwrap(), [0xff, 0xd8, 0x00]);
    }

    #[test]
    fn percent_decoding() {
        assert_eq!(percent_decode("%2Fdocs%2F%EC%8A%A4.md").unwrap(), "/docs/스.md");
        assert_eq!(percent_decode("plain").unwrap(), "plain");
        assert!(percent_decode("%zz").is_none());
        assert!(percent_decode("%e").is_none());
    }

    #[test]
    fn atomic_write_replaces_and_preserves_symlink() {
        let dir = tempfile::tempdir().unwrap();
        let real = dir.path().join("real.md");
        fs::write(&real, "old").unwrap();
        #[cfg(unix)]
        {
            let link = dir.path().join("link.md");
            std::os::unix::fs::symlink(&real, &link).unwrap();
            write_text_atomic(&link, "new").unwrap();
            assert!(fs::symlink_metadata(&link).unwrap().file_type().is_symlink());
        }
        #[cfg(not(unix))]
        write_text_atomic(&real, "new").unwrap();
        assert_eq!(read_text(&real).unwrap(), "new");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), if cfg!(unix) { 2 } else { 1 });
    }

    #[test]
    fn writes_bytes_verbatim_crlf_and_bom() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("win.md");
        let text = "\u{feff}# Title\r\n\r\nBody\r\n";
        write_text_atomic(&p, text).unwrap();
        assert_eq!(fs::read(&p).unwrap(), text.as_bytes());
        assert_eq!(read_text(&p).unwrap(), text);
    }

    #[test]
    fn creates_new_files() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("new file.md");
        write_text_atomic(&p, "x").unwrap();
        assert_eq!(read_text(&p).unwrap(), "x");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn refuses_read_only_files_and_leaves_no_temp() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("locked.md");
        fs::write(&p, "keep").unwrap();
        let mut perms = fs::metadata(&p).unwrap().permissions();
        perms.set_readonly(true);
        fs::set_permissions(&p, perms.clone()).unwrap();
        let err = write_text_atomic(&p, "new").unwrap_err();
        assert!(err.contains("read-only"), "{err}");
        assert_eq!(fs::read_to_string(&p).unwrap(), "keep");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
        #[allow(clippy::permissions_set_readonly_false)]
        perms.set_readonly(false);
        fs::set_permissions(&p, perms).unwrap();
    }

    #[test]
    fn rejects_non_utf8() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("bin.md");
        fs::write(&p, [0x61, 0xff, 0x00]).unwrap();
        let err = read_text(&p).unwrap_err();
        assert!(err.contains("not UTF-8"), "{err}");
    }

    #[test]
    fn names_utf16_files() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("notepad.md");
        fs::write(&p, [0xff, 0xfe, b'#', 0x00]).unwrap();
        let err = read_text(&p).unwrap_err();
        assert!(err.contains("UTF-16"), "{err}");
    }

    #[test]
    fn retries_only_retryable_errors() {
        let calls = Cell::new(0);
        let flaky = || {
            calls.set(calls.get() + 1);
            if calls.get() < 3 { Err(io::Error::other("busy")) } else { Ok(calls.get()) }
        };
        assert_eq!(with_retries(5, Duration::ZERO, flaky, |_| true).unwrap(), 3);

        calls.set(0);
        let failing = || -> io::Result<()> {
            calls.set(calls.get() + 1);
            Err(io::Error::other("nope"))
        };
        assert!(with_retries(5, Duration::ZERO, failing, |_| false).is_err());
        assert_eq!(calls.get(), 1);

        calls.set(0);
        assert!(with_retries(4, Duration::ZERO, failing, |_| true).is_err());
        assert_eq!(calls.get(), 4);
    }

    #[test]
    fn lock_errors_are_windows_only() {
        let sharing = io::Error::from_raw_os_error(32);
        assert_eq!(is_transient_lock(&sharing), cfg!(windows));
        assert!(!is_transient_lock(&io::Error::other("x")));
    }
}
