//! Cadangan harian ke iCloud Drive (atau folder Dokumen kalau iCloud tidak aktif)

use chrono::Local;
use std::{
    fs,
    path::{Path, PathBuf},
};

const SIMPAN: usize = 90;

/// (folder, apakah di iCloud)
pub fn folder(rumah: &Path, dokumen: &Path) -> (PathBuf, bool) {
    let icloud = rumah.join("Library/Mobile Documents/com~apple~CloudDocs");
    if icloud.is_dir() {
        (icloud.join("Tanda Sapa/Cadangan TandaSapa Desk"), true)
    } else {
        (dokumen.join("Cadangan TandaSapa Desk"), false)
    }
}

fn harian(dir: &Path) -> Vec<String> {
    let mut n: Vec<String> = fs::read_dir(dir).into_iter().flatten().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).filter(|n| n.starts_with("harian_") && n.ends_with(".json")).collect();
    n.sort();
    n
}

pub fn terakhir(dir: &Path) -> Option<String> {
    harian(dir).last().map(|n| n["harian_".len()..n.len() - 5].to_string())
}

pub fn simpan(dir: &Path, isi: &str, manual: bool) -> Result<(), String> {
    let nama = if manual { format!("manual_{}.json", Local::now().format("%Y-%m-%d_%H%M%S")) } else { format!("harian_{}.json", Local::now().format("%Y-%m-%d")) };
    let file = dir.join(&nama);
    if !manual && (file.exists() || dir.join(format!(".{nama}.icloud")).exists()) {
        return Ok(());
    }
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let tmp = dir.join(format!("{nama}.tmp"));
    fs::write(&tmp, isi).and_then(|_| fs::rename(&tmp, &file)).map_err(|e| e.to_string())?;
    let lama = harian(dir);
    for n in lama.iter().take(lama.len().saturating_sub(SIMPAN)) {
        let _ = fs::remove_file(dir.join(n));
    }
    Ok(())
}

#[cfg(test)]
mod tes {
    use super::*;
    #[test]
    fn sekali_sehari_dan_dibatasi() {
        let t = tempfile::tempdir().unwrap();
        let (d, ic) = folder(t.path(), &t.path().join("Documents"));
        assert!(!ic);
        fs::create_dir_all(&d).unwrap();
        for i in 0..95 {
            fs::write(d.join(format!("harian_2020-{:02}-{:02}.json", i / 28 + 1, i % 28 + 1)), "").unwrap();
        }
        simpan(&d, "a", false).unwrap();
        simpan(&d, "b", false).unwrap();
        assert_eq!(harian(&d).len(), SIMPAN);
        let baru = format!("harian_{}.json", terakhir(&d).unwrap());
        assert_eq!(fs::read_to_string(d.join(baru)).unwrap(), "a");
        fs::create_dir_all(t.path().join("Library/Mobile Documents/com~apple~CloudDocs")).unwrap();
        assert!(folder(t.path(), t.path()).1);
    }
}
