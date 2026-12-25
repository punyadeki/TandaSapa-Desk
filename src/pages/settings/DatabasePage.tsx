import React from 'react';
import { ArrowUpDown, CloudCheck, CloudOff, Download, RefreshCw } from 'lucide-react';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useFeedback } from '../../components/ui/Feedback';
import { isoToday } from '../../utils/status';

interface DatabasePageProps {
  status: 'synced' | 'syncing' | 'offline' | 'error';
  lastSynced: string;
  counts: { label: string; value: number; note: string }[];
  /** Everything needed for a full JSON backup */
  snapshot: () => Record<string, unknown>;
  onForceSync: () => void;
  onOpenImportExport: () => void;
}

export const DatabasePage: React.FC<DatabasePageProps> = ({ status, lastSynced, counts, snapshot, onForceSync, onOpenImportExport }) => {
  const { toast } = useFeedback();

  const downloadBackup = () => {
    const data = { exportedAt: new Date().toISOString(), app: 'tandasapa-tracker', ...snapshot() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-tandasapa-${isoToday()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Backup JSON diunduh');
  };

  const online = status === 'synced' || status === 'syncing';

  return (
    <div className="space-y-6">
      <Card className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between md:p-6">
        <div className="flex items-center gap-4">
          <span className={`flex h-12 w-12 items-center justify-center rounded-full ${online ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'}`}>
            {online ? <CloudCheck className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
          </span>
          <div>
            <p className="font-serif text-xl text-zinc-900">
              Cloud Firestore <span className="italic text-zinc-400">{status === 'synced' ? 'tersinkron.' : status === 'syncing' ? 'menyinkronkan…' : 'terputus.'}</span>
            </p>
            <p className="text-xs text-zinc-400">Perubahan tersimpan otomatis ke semua perangkat · terakhir {lastSynced}</p>
          </div>
        </div>
        <Button icon={RefreshCw} onClick={onForceSync}>
          Sinkron ulang semua
        </Button>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title="Isi" accent="database" />
        <ul className="divide-y divide-zinc-100">
          {counts.map(c => (
            <li key={c.label} className="flex items-center justify-between gap-4 px-5 py-3 md:px-6">
              <div>
                <p className="text-sm text-zinc-800">{c.label}</p>
                <p className="text-[11px] text-zinc-400">{c.note}</p>
              </div>
              <span className="font-mono text-sm text-zinc-900">{c.value}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="grid gap-px overflow-hidden bg-zinc-200/80 md:grid-cols-2">
        <div className="bg-white p-5 md:p-6">
          <p className="font-serif text-lg text-zinc-900">
            Backup <span className="italic text-zinc-400">lengkap</span>
          </p>
          <p className="mt-1 text-xs text-zinc-500">Semua project, pengeluaran, master data dan pengaturan dalam satu file JSON. Simpan rutin di Google Drive.</p>
          <Button className="mt-4" icon={Download} onClick={downloadBackup}>
            Unduh backup JSON
          </Button>
        </div>
        <div className="bg-white p-5 md:p-6">
          <p className="font-serif text-lg text-zinc-900">
            Import / export <span className="italic text-zinc-400">CSV</span>
          </p>
          <p className="mt-1 text-xs text-zinc-500">Pindahkan daftar project dari atau ke Google Sheets / Excel.</p>
          <Button className="mt-4" icon={ArrowUpDown} onClick={onOpenImportExport}>
            Buka import / export
          </Button>
        </div>
      </Card>
    </div>
  );
};
