import { useEffect, useState } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { relaunch } from '@tauri-apps/plugin-process';
import { check, type Update } from '@tauri-apps/plugin-updater';

export type UpdateState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'latest' }
  | { kind: 'available'; version: string; notes: string }
  | { kind: 'downloading'; percent: number | null }
  | { kind: 'error'; message: string };

let state: UpdateState = { kind: 'idle' };
let pending: Update | null = null;
const listeners = new Set<(s: UpdateState) => void>();
const set = (s: UpdateState) => {
  state = s;
  listeners.forEach(l => l(s));
};

/** `quiet`: pengecekan otomatis tidak menampilkan error, mis. saat offline */
export async function checkForUpdate(quiet = false): Promise<void> {
  if (state.kind === 'checking' || state.kind === 'downloading' || (quiet && state.kind === 'available')) return;
  if (!quiet) set({ kind: 'checking' });
  try {
    pending = await check();
    if (pending) set({ kind: 'available', version: pending.version, notes: pending.body || '' });
    else set({ kind: quiet ? 'idle' : 'latest' });
  } catch (e) {
    console.warn('Cek pembaruan gagal:', e);
    if (!quiet) set({ kind: 'error', message: 'Belum bisa mengambil info versi terbaru dari GitHub. Periksa internet, dan pastikan repo rilisnya publik.' });
  }
}

export async function installUpdate(): Promise<void> {
  if (!pending) return;
  let total = 0;
  let done = 0;
  set({ kind: 'downloading', percent: null });
  try {
    await pending.downloadAndInstall(ev => {
      if (ev.event === 'Started') total = ev.data.contentLength || 0;
      if (ev.event === 'Progress') {
        done += ev.data.chunkLength;
        set({ kind: 'downloading', percent: total ? Math.min(100, Math.round((done / total) * 100)) : null });
      }
    });
    await relaunch();
  } catch (e) {
    console.error('Pembaruan gagal:', e);
    set({ kind: 'error', message: `Pembaruan gagal dipasang: ${e}` });
  }
}

export function useUpdate(): UpdateState {
  const [s, setS] = useState(state);
  useEffect(() => {
    listeners.add(setS);
    setS(state);
    return () => void listeners.delete(setS);
  }, []);
  return s;
}

export function useAppVersion(): string {
  const [v, setV] = useState('');
  useEffect(() => void getVersion().then(setV), []);
  return v;
}

/** Cek saat aplikasi dibuka dan tiap 6 jam */
export function startUpdateChecks() {
  setTimeout(() => checkForUpdate(true), 5_000);
  setInterval(() => checkForUpdate(true), 6 * 3600_000);
}
