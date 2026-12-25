import React, { useEffect, useState } from 'react';
import { Archive, Download, FolderOpen, RefreshCw } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useFeedback } from '../../components/ui/Feedback';
import { checkForUpdate, installUpdate, useAppVersion, useUpdate } from '../../desktop/update';
import { runBackup } from '../../desktop/backup';

interface BackupInfo {
  folder: string;
  icloud: boolean;
  terakhir: string | null;
}

export const AppPage: React.FC<{ snapshot: () => Record<string, unknown>; canBackup: boolean }> = ({ snapshot, canBackup }) => {
  const { toast } = useFeedback();
  const version = useAppVersion();
  const update = useUpdate();
  const [info, setInfo] = useState<BackupInfo | null>(null);
  const load = () => invoke<BackupInfo>('info_cadangan').then(setInfo).catch(() => undefined);
  useEffect(() => void load(), []);

  const message = {
    idle: 'Pembaruan dicek otomatis saat aplikasi dibuka dan tiap 6 jam.',
    checking: 'Mengecek pembaruan…',
    latest: 'Ini sudah versi terbaru.',
    available: update.kind === 'available' ? `Versi ${update.version} tersedia.` : '',
    downloading: 'Mengunduh pembaruan. Aplikasi akan dibuka ulang.',
    error: update.kind === 'error' ? update.message : ''
  }[update.kind];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="TandaSapa" accent={`Desk ${version}`} />
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 md:p-6">
          <p className={`text-sm ${update.kind === 'error' ? 'text-rose-600' : 'text-zinc-600'}`}>{message}</p>
          {update.kind === 'available' ? (
            <Button variant="primary" icon={Download} onClick={installUpdate}>
              Perbarui sekarang
            </Button>
          ) : (
            <Button icon={RefreshCw} disabled={update.kind === 'checking' || update.kind === 'downloading'} onClick={() => checkForUpdate()}>
              Cek pembaruan
            </Button>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Cadangan" accent="harian" description="Salinan seluruh data disimpan sekali sehari di komputer ini, 90 hari terakhir." />
        <div className="space-y-4 p-5 md:p-6">
          {canBackup ? (
            <>
              {info && (
                <p className="text-sm text-zinc-600">
                  {info.icloud ? 'Tersimpan di iCloud Drive' : 'Tersimpan di folder Dokumen'}
                  {info.terakhir ? ` · terakhir ${info.terakhir}` : ' · belum ada cadangan'}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  icon={Archive}
                  onClick={() =>
                    runBackup(snapshot(), true)
                      .then(() => {
                        toast('Cadangan tersimpan');
                        load();
                      })
                      .catch(e => toast(`Gagal membuat cadangan: ${e}`, 'error'))
                  }
                >
                  Cadangkan sekarang
                </Button>
                <Button icon={FolderOpen} onClick={() => invoke('buka_cadangan').catch(e => toast(String(e), 'error'))}>
                  Buka folder
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-zinc-600">Cadangan hanya dibuat di akun Admin, karena akun lain tidak bisa membaca semua data.</p>
          )}
        </div>
      </Card>
    </div>
  );
};
