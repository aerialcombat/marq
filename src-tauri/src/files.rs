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

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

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
