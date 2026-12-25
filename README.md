# TandaSapa Desk

Aplikasi Mac (Intel dan Apple Silicon) untuk project, jadwal, invoice, dan keuangan Tandasapa. Dibuat dengan Tauri: mesinnya Rust, tampilannya React dari web tracker.

Datanya di Cloud Firestore, database yang sama dengan web tracker. Perubahan di web, di aplikasi, dan di komputer lain langsung sama, dan sinkron otomatis ke Google Calendar tetap jalan.

## Memasang

1. Unduh file `.dmg` dari halaman Releases dan geser aplikasinya ke Applications.
2. Saat pertama dibuka, macOS bisa menolak karena aplikasi ini tidak didaftarkan ke Apple. Buka System Settings → Privacy & Security → **Open Anyway**.
3. Klik **Masuk dengan Google**. Login dilanjutkan di browser. Hanya email yang didaftarkan admin yang bisa masuk.
4. Isi ID kalender tim di Pengaturan → Google Calendar.

## Merilis versi baru

Naikkan `version` di `package.json`, lalu push ke `main`. GitHub Actions membuat aplikasinya dan menerbitkan rilis. Aplikasi yang terpasang menawarkan pembaruan saat dibuka atau paling lama 6 jam kemudian.

Secret yang dibutuhkan (Settings → Secrets and variables → Actions): `TAURI_SIGNING_PRIVATE_KEY`, isi file `tandasapa-desk.key`. Tanpa kunci yang sama, aplikasi yang sudah terpasang menolak pembaruan, jadi simpan kunci itu baik-baik dan jangan masukkan ke repo.

Repo harus publik supaya aplikasi bisa mengunduh pembaruan.

## Data

Repo ini tidak berisi data. Klien, harga, biaya, kru, dan rekening hanya ada di Firestore, dan hanya bisa dibaca akun Google yang terdaftar (`firestore.rules`). `firebase-applet-config.json` hanya alamat project Firebase, bukan kunci akses.

## Struktur

| Bagian | Isi |
|---|---|
| `src/` | Tampilan dan rumus |
| `src/desktop/` | Pembaruan, cadangan, simpan file, link keluar |
| `src-tauri/src/login.rs` | Login Google lewat browser |
| `src-tauri/src/cadangan.rs` | Cadangan harian ke iCloud Drive |
| `firestore.rules` | Aturan akses database |

Menjalankan di komputer: `npm install`, lalu `npm run tauri dev`.
