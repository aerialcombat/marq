//! Document file I/O. Writes are atomic: a crash mid-save never leaves a
//! truncated document behind.

use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};

fn resolve(path: &Path) -> PathBuf {
    // Write through symlinks to their target instead of replacing the link.
    fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

pub fn read_text(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| format!("Could not read {}: {e}", path.display()))?;
    String::from_utf8(bytes).map_err(|_| format!("{} is not UTF-8 text.", path.display()))
}

pub fn write_text_atomic(path: &Path, contents: &str) -> Result<(), String> {
    let target = resolve(path);
    let dir = target.parent().ok_or("Invalid file path.")?;
    let name = target.file_name().ok_or("Invalid file path.")?.to_string_lossy();
    let tmp = dir.join(format!(".{name}.folio-save"));

    let result = (|| -> std::io::Result<()> {
        let mut file = File::create(&tmp)?;
        file.write_all(contents.as_bytes())?;
        file.sync_all()?;
        if let Ok(meta) = fs::metadata(&target) {
            fs::set_permissions(&tmp, meta.permissions())?;
        }
        fs::rename(&tmp, &target)
    })();

    result.map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("Could not save {}: {e}", target.display())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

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
    fn rejects_non_utf8() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("bin.md");
        fs::write(&p, [0xff, 0xfe, 0x00]).unwrap();
        assert!(read_text(&p).is_err());
    }
}
