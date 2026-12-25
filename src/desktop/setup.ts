/**
 * Penyesuaian supaya kode web berjalan di jendela aplikasi: unduhan jadi dialog simpan, link keluar dibuka di
 * browser, dan salin memakai papan klip sistem. Dijalankan sekali dari main.tsx sebelum aplikasi tampil.
 */
import { invoke } from '@tauri-apps/api/core';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { openUrl } from '@tauri-apps/plugin-opener';

const blobs = new Map<string, Blob>();
const createObjectURL = URL.createObjectURL.bind(URL);
URL.createObjectURL = (obj: Blob | MediaSource) => {
  const url = createObjectURL(obj);
  if (obj instanceof Blob) {
    blobs.set(url, obj);
    setTimeout(() => blobs.delete(url), 60_000);
  }
  return url;
};

const click = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () {
  const blob = this.hasAttribute('download') ? blobs.get(this.href) : undefined;
  if (!blob) return click.call(this);
  const nama = this.download || 'tandasapa.txt';
  // blob.text() membuang BOM yang dibutuhkan Excel, jadi dikirim sebagai byte
  blob.arrayBuffer().then(b => invoke('simpan_file', { nama, isi: Array.from(new Uint8Array(b)) })).catch(e => console.error('Gagal menyimpan file:', e));
};

function openOutside(url: string) {
  if (/^(https?:|mailto:)/i.test(url)) openUrl(url).catch(e => console.error('Gagal membuka link:', e));
  else if (url.startsWith('data:')) invoke('buka_lampiran', { url }).catch(e => console.error('Gagal membuka lampiran:', e));
}
window.open = ((url?: string | URL) => {
  if (url) openOutside(String(url));
  return null;
}) as typeof window.open;
document.addEventListener('click', e => {
  const a = (e.target as Element | null)?.closest?.('a[target="_blank"]') as HTMLAnchorElement | null;
  if (!a) return;
  e.preventDefault();
  openOutside(a.href);
});

Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
document.documentElement.classList.add(/Mac/.test(navigator.userAgent) ? 'os-mac' : 'os-lain');
