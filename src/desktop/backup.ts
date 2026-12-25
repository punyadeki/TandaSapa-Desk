import { invoke } from '@tauri-apps/api/core';

/** Isinya sama dengan "Unduh backup JSON" di halaman Database */
export function runBackup(snapshot: Record<string, unknown>, manual = false): Promise<void> {
  return invoke('cadangkan', { isi: JSON.stringify({ exportedAt: new Date().toISOString(), app: 'tandasapa-tracker', ...snapshot }, null, 2), manual });
}
