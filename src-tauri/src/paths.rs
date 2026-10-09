//! Document path identity: the one place that decides how a path is stored
//! and whether two paths are the same document ("already open", Open Recent).

use std::ffi::OsString;
use std::path::{Path, PathBuf};

/// Absolute, symlink-resolved form of `path`, for storage and display.
///
/// Uses `dunce` so Windows paths stay `C:\…` / `\\server\share\…` instead of
/// the `\\?\C:\…` verbatim form `std::fs::canonicalize` returns there (which
/// would leak into window titles, Open Recent and image resolution).
pub fn normalize(path: &Path) -> PathBuf {
    dunce::canonicalize(path)
        .or_else(|_| std::path::absolute(path))
        .unwrap_or_else(|_| path.to_path_buf())
}

/// Whether `a` and `b` name the same file.
///
/// Existing files are compared by identity (volume + file index on Windows,
/// device + inode elsewhere), which sees through case differences, symlinks,
/// hard links and 8.3 short names. Paths that cannot be opened fall back to
/// text comparison — case-insensitive on Windows, where the file system is.
pub fn same_file(a: &Path, b: &Path) -> bool {
    a == b
        || ::same_file::is_same_file(a, b).unwrap_or_else(|_| {
            if cfg!(windows) {
                same_windows_path(&a.to_string_lossy(), &b.to_string_lossy())
            } else {
                false
            }
        })
}

/// Windows path text equality: case-insensitive, either separator, ignoring
/// a `\\?\` verbatim prefix.
pub fn same_windows_path(a: &str, b: &str) -> bool {
    fn key(p: &str) -> String {
        let p = p.replace('/', "\\");
        let p = p.strip_prefix(r"\\?\UNC\").map(|rest| format!(r"\\{rest}")).unwrap_or(p);
        let p = p.strip_prefix(r"\\?\").map(str::to_owned).unwrap_or(p);
        p.trim_end_matches('\\').to_lowercase()
    }
    key(a) == key(b)
}

/// Document files named on a command line (argv without the program name).
///
/// On Windows and Linux this is how files arrive from Explorer / file managers
/// ("Open with", double-click) and from a second launch. Relative paths are
/// resolved against `cwd` — the launching process's directory, which for a
/// second instance differs from ours. Flags and non-files are skipped;
/// duplicates are dropped.
pub fn from_args(args: impl IntoIterator<Item = OsString>, cwd: &Path) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = Vec::new();
    for arg in args {
        if arg.to_string_lossy().starts_with('-') {
            continue;
        }
        let path = cwd.join(arg);
        if !path.is_file() {
            continue;
        }
        let path = normalize(&path);
        if !out.iter().any(|p| same_file(p, &path)) {
            out.push(path);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn windows_path_text_equality() {
        assert!(same_windows_path(r"C:\Users\Zoë\Notes.md", r"c:\users\ZOË\notes.MD"));
        assert!(same_windows_path(r"C:\Users\a\b.md", "C:/Users/a/b.md"));
        assert!(same_windows_path(r"\\?\C:\a\b.md", r"C:\a\b.md"));
        assert!(same_windows_path(r"\\?\UNC\server\share\b.md", r"\\Server\Share\b.md"));
        assert!(same_windows_path(r"C:\a\", r"C:\a"));
        assert!(!same_windows_path(r"C:\a\b.md", r"D:\a\b.md"));
        assert!(!same_windows_path(r"C:\a\b.md", r"C:\a\b.markdown"));
    }

    #[test]
    fn same_file_sees_through_spelling() {
        let dir = tempfile::tempdir().unwrap();
        let a = dir.path().join("a.md");
        let b = dir.path().join("b.md");
        fs::write(&a, "a").unwrap();
        fs::write(&b, "b").unwrap();
        assert!(same_file(&a, &a));
        assert!(same_file(&a, &dir.path().join("./a.md")));
        assert!(!same_file(&a, &b));
        #[cfg(unix)]
        {
            let link = dir.path().join("link.md");
            std::os::unix::fs::symlink(&a, &link).unwrap();
            assert!(same_file(&a, &link));
        }
        // Case-insensitive volumes (default on Windows and macOS): different case, same file.
        let upper = dir.path().join("A.MD");
        if upper.exists() {
            assert!(same_file(&a, &upper));
        }
    }

    #[test]
    fn same_file_for_missing_paths_compares_text() {
        let a = Path::new("/no/such/dir/a.md");
        assert!(same_file(a, a));
        assert!(!same_file(a, Path::new("/no/such/dir/b.md")));
    }

    #[test]
    fn normalize_makes_absolute_without_verbatim_prefix() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("doc.md");
        fs::write(&file, "x").unwrap();
        let n = normalize(&dir.path().join("./doc.md"));
        assert!(n.is_absolute());
        assert!(!n.to_string_lossy().starts_with(r"\\?\"));
        assert!(same_file(&n, &file));
        // Missing files still become absolute.
        assert!(normalize(Path::new("missing.md")).is_absolute());
    }

    #[test]
    fn args_resolve_against_cwd_and_skip_noise() {
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir(dir.path().join("sub")).unwrap();
        fs::write(dir.path().join("sub/one.md"), "1").unwrap();
        fs::write(dir.path().join("two file.md"), "2").unwrap();
        let args = ["sub/one.md", "--flag", "missing.md", "sub", "two file.md", "./sub/one.md"]
            .map(OsString::from)
            .to_vec();
        let got = from_args(args.into_iter().chain([dir.path().join("two file.md").into_os_string()]), dir.path());
        assert_eq!(got.len(), 2, "{got:?}");
        assert!(same_file(&got[0], &dir.path().join("sub/one.md")));
        assert!(same_file(&got[1], &dir.path().join("two file.md")));
        assert!(got.iter().all(|p| p.is_absolute()));
    }
}
