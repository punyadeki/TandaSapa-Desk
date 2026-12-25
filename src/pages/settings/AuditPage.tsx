import React, { useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import { AuditLog } from '../../types';
import { Badge, Card, EmptyState, Segmented } from '../../components/ui/Card';

type Entity = 'ALL' | AuditLog['entityType'];
const ACTION_LABEL: Record<AuditLog['action'], string> = { CREATE: 'Tambah', UPDATE: 'Ubah', DELETE: 'Hapus', IMPORT: 'Import' };

export const AuditPage: React.FC<{ logs: AuditLog[] }> = ({ logs }) => {
  const [entity, setEntity] = useState<Entity>('ALL');
  const [query, setQuery] = useState('');

  const visible = useMemo(
    () =>
      logs
        .filter(l => entity === 'ALL' || l.entityType === entity)
        .filter(l => !query || `${l.details} ${l.userName}`.toLowerCase().includes(query.toLowerCase()))
        .slice(0, 400),
    [logs, entity, query]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Entity>
          layoutId="audit-entity"
          value={entity}
          onChange={setEntity}
          options={[
            { value: 'ALL', label: 'Semua' },
            { value: 'PROJECT', label: 'Project' },
            { value: 'EXPENSE', label: 'Pengeluaran' },
            { value: 'OTHER', label: 'Akun & sistem' }
          ]}
        />
        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-zinc-400" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari aktivitas…" className="w-56 rounded-full border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-zinc-900" />
        </label>
      </div>
      <Card className="overflow-hidden">
        {visible.length === 0 ? (
          <EmptyState icon={History} title="Belum ada" accent="aktivitas." compact description="Setiap perubahan data oleh tim tercatat di sini." />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {visible.map(l => (
              <li key={l.id} className="flex items-start gap-4 px-5 py-3 md:px-6">
                <span className="w-24 shrink-0 pt-0.5 text-[11px] text-zinc-400">
                  {new Date(l.timestamp).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-zinc-800">{l.details}</p>
                  <p className="text-[11px] text-zinc-400">
                    {l.userName} · {l.userRole}
                    {l.email && ` · ${l.email}`}
                  </p>
                </div>
                <Badge tone={l.action === 'DELETE' ? 'negative' : l.action === 'CREATE' ? 'positive' : 'neutral'}>{ACTION_LABEL[l.action]}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="text-[11px] text-zinc-400">
        Log tersimpan di cloud dan tidak bisa diubah atau dihapus, termasuk oleh Admin. Waktu dan email dicap server. Menampilkan 500 aktivitas terakhir.
      </p>
    </div>
  );
};
