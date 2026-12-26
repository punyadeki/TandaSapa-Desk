mod cadangan;
mod login;

use base64::Engine;
use serde_json::{json, Value};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

fn ke_depan(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

/// Buka halaman login di browser dan tunggu token Google-nya. null = dibatalkan
#[tauri::command]
async fn login_google(app: AppHandle) -> Result<Option<String>, String> {
    let a = app.clone();
    let hasil = tauri::async_runtime::spawn_blocking(move || login::masuk(|url| a.opener().open_url(url, None::<&str>).map_err(|e| format!("browser tidak bisa dibuka: {e}"))))
        .await
        .map_err(|e| e.to_string())??;
    if hasil.is_some() {
        ke_depan(&app);
    }
    Ok(hasil)
}

#[tauri::command]
fn batal_login() {
    login::batal()
}

/// Dialog simpan file. false = dibatalkan
#[tauri::command]
async fn simpan_file(app: AppHandle, nama: String, isi: Vec<u8>) -> Result<bool, String> {
    let ekor = nama.rsplit_once('.').map(|(_, e)| e.to_string());
    tauri::async_runtime::spawn_blocking(move || {
        let mut d = app.dialog().file().set_file_name(&nama);
        if let Some(e) = &ekor {
            d = d.add_filter(e.to_uppercase(), &[e.as_str()]);
        }
        if let Ok(p) = app.path().download_dir() {
            d = d.set_directory(p);
        }
        match d.blocking_save_file() {
            Some(f) => std::fs::write(f.into_path().map_err(|e| e.to_string())?, isi).map(|_| true).map_err(|e| e.to_string()),
            None => Ok(false),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Nama file yang belum dipakai: "a.pdf", "a (2).pdf", ... supaya invoice lama tidak tertimpa
fn nama_kosong(dir: &std::path::Path, nama: &str) -> PathBuf {
    // Hanya nama file, tanpa folder
    let nama = nama.replace(['/', '\\'], "-");
    let (batang, ekor) = nama.rsplit_once('.').map(|(b, e)| (b.to_string(), format!(".{e}"))).unwrap_or((nama.clone(), String::new()));
    let mut file = dir.join(&nama);
    let mut n = 2;
    while file.exists() {
        file = dir.join(format!("{batang} ({n}){ekor}"));
        n += 1;
    }
    file
}

/// Simpan PDF langsung ke Downloads lalu buka. Mengembalikan nama filenya
#[tauri::command]
async fn simpan_pdf(app: AppHandle, nama: String, isi: Vec<u8>) -> Result<String, String> {
    if !isi.starts_with(b"%PDF-") || !nama.to_lowercase().ends_with(".pdf") {
        return Err("isi file bukan PDF".into());
    }
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = nama_kosong(&dir, &nama);
    std::fs::write(&file, isi).map_err(|e| format!("folder Downloads tidak bisa ditulis: {e}"))?;
    // File sudah tersimpan; gagal membuka bukan kegagalan menyimpan
    let _ = app.opener().open_path(file.to_string_lossy(), None::<&str>);
    Ok(file.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or(nama))
}

/// Bukti transfer disimpan sebagai data URL; buka dengan aplikasi gambar/PDF bawaan
#[tauri::command]
async fn buka_lampiran(app: AppHandle, url: String) -> Result<(), String> {
    let (jenis, isi) = url.strip_prefix("data:").and_then(|u| u.split_once(";base64,")).ok_or("lampiran tidak dikenal")?;
    let ekor = match jenis {
        "image/png" => "png",
        "image/jpeg" => "jpg",
        "image/webp" => "webp",
        "application/pdf" => "pdf",
        _ => return Err("jenis lampiran tidak didukung".into()),
    };
    let byte = base64::engine::general_purpose::STANDARD.decode(isi).map_err(|e| e.to_string())?;
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("lampiran");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join(format!("bukti-{}.{ekor}", chrono::Local::now().timestamp_millis()));
    std::fs::write(&file, byte).map_err(|e| e.to_string())?;
    app.opener().open_path(file.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())
}

fn folder_cadangan(app: &AppHandle) -> Result<(PathBuf, bool), String> {
    let p = app.path();
    Ok(cadangan::folder(&p.home_dir().map_err(|e| e.to_string())?, &p.document_dir().map_err(|e| e.to_string())?))
}
#[tauri::command]
async fn cadangkan(app: AppHandle, isi: String, manual: bool) -> Result<(), String> {
    cadangan::simpan(&folder_cadangan(&app)?.0, &isi, manual)
}
#[tauri::command]
async fn info_cadangan(app: AppHandle) -> Result<Value, String> {
    let (dir, icloud) = folder_cadangan(&app)?;
    Ok(json!({"folder": dir, "icloud": icloud, "terakhir": cadangan::terakhir(&dir)}))
}
#[tauri::command]
async fn buka_cadangan(app: AppHandle) -> Result<(), String> {
    let dir = folder_cadangan(&app)?.0;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    app.opener().open_path(dir.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| ke_depan(app)))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![login_google, batal_login, simpan_file, simpan_pdf, buka_lampiran, cadangkan, info_cadangan, buka_cadangan])
        .run(tauri::generate_context!())
        .expect("TandaSapa Desk gagal dijalankan");
}

#[cfg(test)]
mod tests {
    use super::nama_kosong;

    #[test]
    fn nama_pdf_tidak_menimpa_dan_tetap_di_folder() {
        let dir = std::env::temp_dir().join(format!("tsd-pdf-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let a = nama_kosong(&dir, "INV-1 - Putri & Aldi.pdf");
        assert_eq!(a, dir.join("INV-1 - Putri & Aldi.pdf"));
        std::fs::write(&a, b"x").unwrap();
        assert_eq!(nama_kosong(&dir, "INV-1 - Putri & Aldi.pdf"), dir.join("INV-1 - Putri & Aldi (2).pdf"));
        assert_eq!(nama_kosong(&dir, "../luar.pdf").parent().unwrap(), dir);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
