//! Login Google lewat browser. Server kecil di 127.0.0.1 menyajikan halaman login dan menerima token Google-nya.
//! Setiap percobaan memakai kode acak, dan server mati begitu selesai, dibatalkan, atau setelah 5 menit.

use std::{
    io::{BufRead, BufReader, Read, Write},
    net::{TcpListener, TcpStream},
    sync::atomic::{AtomicU64, Ordering},
    time::{Duration, Instant},
};

const HTML: &str = include_str!("../login/login.html");
const JS: &str = include_str!("../login/login.js");
const BATAS: Duration = Duration::from_secs(300);

/// Percobaan login yang sedang berlaku; percobaan baru atau pembatalan mematikan yang lama
static GILIRAN: AtomicU64 = AtomicU64::new(0);

pub fn batal() {
    GILIRAN.fetch_add(1, Ordering::SeqCst);
}

fn kode_acak() -> Result<String, String> {
    let mut b = [0u8; 32];
    getrandom::fill(&mut b).map_err(|e| e.to_string())?;
    Ok(b.iter().map(|x| format!("{x:02x}")).collect())
}

fn jawab(s: &mut TcpStream, status: &str, jenis: &str, isi: &str) {
    let _ = write!(
        s,
        "HTTP/1.1 {status}\r\nContent-Type: {jenis}; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Frame-Options: DENY\r\nConnection: close\r\n\r\n{isi}",
        isi.len()
    );
}

/// Mengembalikan token kalau permintaan ini membawa kode yang benar
fn layani(s: &mut TcpStream, port: u16, kode: &str) -> Option<String> {
    s.set_nonblocking(false).ok()?;
    s.set_read_timeout(Some(Duration::from_secs(5))).ok()?;
    s.set_write_timeout(Some(Duration::from_secs(5))).ok()?;
    let mut r = BufReader::new(s.try_clone().ok()?.take(64 * 1024));
    let mut baris = String::new();
    r.read_line(&mut baris).ok()?;
    let mut awal = baris.split_whitespace();
    let (metode, alamat) = (awal.next()?.to_string(), awal.next()?.to_string());
    let (mut panjang, mut host, mut asal) = (0usize, String::new(), None);
    loop {
        let mut h = String::new();
        if r.read_line(&mut h).ok()? == 0 || h.trim().is_empty() {
            break;
        }
        if let Some((k, v)) = h.split_once(':') {
            match k.to_ascii_lowercase().as_str() {
                "content-length" => panjang = v.trim().parse().ok()?,
                "host" => host = v.trim().to_string(),
                "origin" => asal = Some(v.trim().to_string()),
                _ => {}
            }
        }
    }
    // Menolak situs lain yang mencoba menjangkau server ini lewat nama domain mereka
    if host != format!("localhost:{port}") {
        jawab(s, "403 Forbidden", "text/plain", "");
        return None;
    }
    match (metode.as_str(), alamat.split('?').next()?) {
        ("GET", "/") => jawab(s, "200 OK", "text/html", HTML),
        ("GET", "/login.js") => jawab(s, "200 OK", "text/javascript", JS),
        ("POST", "/selesai") if asal.as_deref() == Some(&format!("http://localhost:{port}")) && panjang <= 32 * 1024 => {
            let mut isi = vec![0; panjang];
            r.read_exact(&mut isi).ok()?;
            let v: serde_json::Value = serde_json::from_slice(&isi).ok()?;
            let token = v["idToken"].as_str().filter(|t| !t.is_empty());
            if v["kode"].as_str() == Some(kode) && token.is_some() {
                jawab(s, "200 OK", "text/plain", "ok");
                return token.map(Into::into);
            }
            jawab(s, "403 Forbidden", "text/plain", "");
        }
        _ => jawab(s, "404 Not Found", "text/plain", ""),
    }
    None
}

/// `buka` dipanggil dengan alamat halaman login. None = dibatalkan
pub fn masuk(buka: impl FnOnce(String) -> Result<(), String>) -> Result<Option<String>, String> {
    let giliran = GILIRAN.fetch_add(1, Ordering::SeqCst) + 1;
    let v4 = TcpListener::bind("127.0.0.1:0").map_err(|e| format!("tidak bisa menyiapkan login: {e}"))?;
    let port = v4.local_addr().map_err(|e| e.to_string())?.port();
    v4.set_nonblocking(true).map_err(|e| e.to_string())?;
    // Sebagian browser mencoba "localhost" lewat IPv6 dulu
    let v6 = TcpListener::bind(("::1", port)).ok().filter(|l| l.set_nonblocking(true).is_ok());
    let kode = kode_acak()?;
    buka(format!("http://localhost:{port}/?kode={kode}"))?;
    let mulai = Instant::now();
    while mulai.elapsed() < BATAS {
        if GILIRAN.load(Ordering::SeqCst) != giliran {
            return Ok(None);
        }
        for l in [Some(&v4), v6.as_ref()].into_iter().flatten() {
            if let Ok((mut s, _)) = l.accept() {
                if let Some(t) = layani(&mut s, port, &kode) {
                    return Ok(Some(t));
                }
            }
        }
        std::thread::sleep(Duration::from_millis(40));
    }
    Err("Waktu login habis. Coba lagi.".into())
}

#[cfg(test)]
mod tes {
    use super::*;
    use std::sync::mpsc;

    fn kirim(port: u16, teks: &str) -> String {
        let mut s = TcpStream::connect(("127.0.0.1", port)).unwrap();
        s.write_all(teks.as_bytes()).unwrap();
        let mut o = String::new();
        let _ = s.read_to_string(&mut o);
        o
    }
    fn post(port: u16, host: &str, asal: &str, isi: &str) -> String {
        kirim(port, &format!("POST /selesai HTTP/1.1\r\nHost: {host}\r\nOrigin: {asal}\r\nContent-Length: {}\r\n\r\n{isi}", isi.len()))
    }

    #[test]
    fn hanya_menerima_kode_dan_asal_yang_benar() {
        let (tx, rx) = mpsc::channel();
        let h = std::thread::spawn(move || masuk(|u| tx.send(u).map_err(|e| e.to_string())));
        let url = rx.recv().unwrap();
        let port: u16 = url["http://localhost:".len()..].split('/').next().unwrap().parse().unwrap();
        let kode = url.split("kode=").nth(1).unwrap();
        let host = format!("localhost:{port}");
        let asal = format!("http://{host}");
        let benar = format!(r#"{{"kode":"{kode}","idToken":"tok"}}"#);
        assert!(kirim(port, &format!("GET /?kode=x HTTP/1.1\r\nHost: {host}\r\n\r\n")).contains("TandaSapa Desk"));
        assert!(kirim(port, "GET / HTTP/1.1\r\nHost: jahat.com\r\n\r\n").starts_with("HTTP/1.1 403"));
        assert!(post(port, &host, "https://jahat.com", &benar).starts_with("HTTP/1.1 404"));
        assert!(post(port, &host, &asal, r#"{"kode":"salah","idToken":"tok"}"#).starts_with("HTTP/1.1 403"));
        assert!(post(port, &host, &asal, &benar).starts_with("HTTP/1.1 200"));
        assert_eq!(h.join().unwrap(), Ok(Some("tok".into())));

        // Percobaan yang dibatalkan berhenti tanpa error
        let (tx, rx) = mpsc::channel();
        let h = std::thread::spawn(move || masuk(|_| tx.send(()).map_err(|e| e.to_string())));
        rx.recv().unwrap();
        batal();
        assert_eq!(h.join().unwrap(), Ok(None));
    }
}
