import React from 'react';
import { BadgeCheck, Users } from 'lucide-react';
import { MasterCrewDirectory, MasterCrewRate } from '../../types';
import { Badge } from '../../components/ui/Card';
import { Num } from '../../components/ui/DataTable';
import { MasterTable } from '../../features/master/MasterTable';
import { formatCurrencyIDR } from '../../utils/formatters';

/** Rate ids referenced by package recipes and crew payroll */
const CORE_RATE_IDS = ['cr1', 'cr2', 'cr3', 'cr4', 'cr5', 'cr6'];

interface CrewPageProps {
  rates: MasterCrewRate[];
  directory: MasterCrewDirectory[];
  onChangeRates: (list: MasterCrewRate[]) => void;
  onChangeDirectory: (list: MasterCrewDirectory[]) => void;
}

export const CrewPage: React.FC<CrewPageProps> = ({ rates, directory, onChangeRates, onChangeDirectory }) => (
  <div className="space-y-6">
    <MasterTable<MasterCrewRate>
      title="Rate card"
      accent="kru"
      description="Honor per event & lembur per jam. Mengubah tarif ikut mengubah HPP paket yang memakainya."
      icon={BadgeCheck}
      itemLabel="Posisi"
      rows={rates}
      columns={[
        {
          key: 'role',
          header: 'Posisi',
          className: 'min-w-[240px]',
          render: r => (
            <div>
              <p className="text-sm text-zinc-900">{r.role}</p>
              {r.keterangan && <p className="max-w-md text-[11px] text-zinc-400">{r.keterangan}</p>}
            </div>
          )
        },
        { key: 'fee', header: 'Honor / event', align: 'right', render: r => <Num>{formatCurrencyIDR(r.feePerEvent)}</Num> },
        { key: 'ot', header: 'Lembur / jam', align: 'right', render: r => <Num>{formatCurrencyIDR(r.feeOvertimePerJam)}</Num> },
        { key: 'id', header: 'Kode', align: 'right', render: r => <span className="font-mono text-[10px] text-zinc-300">{r.id}</span> }
      ]}
      fields={[
        { key: 'role', label: 'Posisi', type: 'text', wide: true, required: true },
        { key: 'feePerEvent', label: 'Honor per event', type: 'money' },
        { key: 'feeOvertimePerJam', label: 'Lembur per jam', type: 'money' },
        { key: 'keterangan', label: 'Tanggung jawab', type: 'textarea', wide: true }
      ]}
      newItem={() => ({ id: `cr-${Date.now()}`, role: '', feePerEvent: 0, feeOvertimePerJam: 0, keterangan: '' })}
      onChange={onChangeRates}
      deleteWarning={r => (CORE_RATE_IDS.includes(r.id) ? 'Posisi ini dipakai resep paket & perhitungan honor. Tetap hapus?' : undefined)}
    />

    <MasterTable<MasterCrewDirectory>
      title="Direktori"
      accent="kru"
      description="Muncul sebagai pilihan saat menugaskan tim di project."
      icon={Users}
      itemLabel="Kru"
      rows={directory}
      columns={[
        {
          key: 'nama',
          header: 'Nama',
          render: c => (
            <div className="flex items-center gap-2">
              <span className="text-sm text-zinc-900">{c.nama}</span>
              {!c.statusAktif && <Badge tone="outline">Nonaktif</Badge>}
            </div>
          )
        },
        { key: 'role', header: 'Posisi', render: c => <span className="text-xs text-zinc-500">{c.role}</span> },
        { key: 'hp', header: 'WhatsApp', render: c => <span className="font-mono text-xs text-zinc-600">{c.noHp || '—'}</span> },
        { key: 'bank', header: 'Rekening', render: c => <span className="font-mono text-xs text-zinc-600">{c.bank ? `${c.bank} ${c.noRekening}` : '—'}</span> }
      ]}
      fields={[
        { key: 'nama', label: 'Nama', type: 'text', required: true },
        { key: 'role', label: 'Posisi utama', type: 'select', options: rates.map(r => r.role) },
        { key: 'noHp', label: 'WhatsApp', type: 'text' },
        { key: 'bank', label: 'Bank', type: 'text' },
        { key: 'noRekening', label: 'No. rekening', type: 'text' },
        { key: 'statusAktif', label: 'Aktif', type: 'switch', hint: 'Kru nonaktif tidak muncul di pilihan tim' }
      ]}
      newItem={() => ({ id: `c-${Date.now()}`, nama: '', role: rates[0]?.role || '', noHp: '', bank: '', noRekening: '', statusAktif: true })}
      onChange={onChangeDirectory}
    />
  </div>
);
