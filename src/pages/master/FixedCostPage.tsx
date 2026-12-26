import React from 'react';
import { Repeat } from 'lucide-react';
import { CostingParams, MasterBahanDanSubs } from '../../types';
import { Badge, Stat, StatGrid } from '../../components/ui/Card';
import { Num } from '../../components/ui/DataTable';
import { MasterTable } from '../../features/master/MasterTable';
import { EXPENSE_CATEGORIES } from '../../features/expenses/expenseMeta';
import { formatCurrencyIDR } from '../../utils/formatters';

interface FixedCostPageProps {
  items: MasterBahanDanSubs[];
  costingParams: CostingParams;
  onChange: (list: MasterBahanDanSubs[]) => void;
}

export const FixedCostPage: React.FC<FixedCostPageProps> = ({ items, costingParams, onChange }) => {
  const monthly = items.filter(i => i.siklusPembayaran !== 'Per Event').reduce((s, i) => s + (Number(i.biayaPerBulan) || 0), 0);
  const perEvent = Math.round(monthly / Math.max(1, costingParams.targetEventsPerMonth));

  return (
    <div className="space-y-6">
      <StatGrid columns={3}>
        <Stat label="Biaya tetap / bulan" value={formatCurrencyIDR(monthly)} hint={`${formatCurrencyIDR(monthly * 12)} per tahun`} />
        <Stat label="Overhead per event" value={formatCurrencyIDR(perEvent)} hint={`Dibagi target ${costingParams.targetEventsPerMonth} event/bulan`} />
        <Stat label="Pos biaya" value={items.length} hint="Muncul sebagai pengingat di Pengeluaran" />
      </StatGrid>

      <MasterTable<MasterBahanDanSubs>
        title="Biaya"
        accent="rutin"
        description="Biaya kantor yang tetap keluar tiap bulan. Catat realisasinya di Keuangan → Pengeluaran."
        icon={Repeat}
        itemLabel="Biaya rutin"
        rows={items}
        columns={[
          {
            key: 'item',
            header: 'Pos biaya',
            className: 'min-w-[240px]',
            render: i => (
              <div>
                <p className="text-sm text-zinc-900">{i.item}</p>
                <p className="text-[11px] text-zinc-400">
                  {i.kategori || i.tipe} · {i.tanggalRenewal || 'Bulanan'}
                </p>
              </div>
            )
          },
          { key: 'cycle', header: 'Siklus', render: i => <Badge tone="outline">{i.siklusPembayaran || 'Bulanan'}</Badge> },
          { key: 'month', header: 'Per bulan', align: 'right', render: i => <Num>{formatCurrencyIDR(i.biayaPerBulan)}</Num> },
          { key: 'year', header: 'Per tahun', align: 'right', render: i => <Num>{formatCurrencyIDR(i.biayaPerTahun || i.biayaPerBulan * 12)}</Num> }
        ]}
        fields={[
          { key: 'item', label: 'Nama pos biaya', type: 'text', wide: true, required: true },
          { key: 'siklusPembayaran', label: 'Siklus bayar', type: 'select', options: ['Bulanan', 'Tahunan', 'Per Event'] },
          { key: 'biayaPerBulan', label: 'Biaya per bulan', type: 'money', hint: 'Diisi bila dibayar bulanan' },
          { key: 'biayaPerTahun', label: 'Biaya per tahun', type: 'money', hint: 'Diisi bila dibayar tahunan; per bulannya dibagi 12' },
          { key: 'tipe', label: 'Jenis', type: 'select', options: ['Biaya Operasional Bulanan', 'Biaya Langganan / Software', 'Bahan Habis Pakai'] },
          { key: 'kategori', label: 'Kategori pengeluaran', type: 'select', options: EXPENSE_CATEGORIES },
          { key: 'tanggalRenewal', label: 'Jatuh tempo', type: 'text', hint: 'mis. Tanggal 25 tiap bulan' },
          { key: 'autoSyncToLogOps', label: 'Ingatkan di Pengeluaran', type: 'switch', hint: 'Tampil di daftar “biaya rutin belum dicatat” setiap bulan' },
          { key: 'keterangan', label: 'Keterangan', type: 'textarea', wide: true }
        ]}
        newItem={() => ({
          id: `bs-${Date.now()}`,
          item: '',
          tipe: 'Biaya Operasional Bulanan',
          kategori: 'Operasional Venue',
          biayaPerBulan: 0,
          biayaPerTahun: 0,
          siklusPembayaran: 'Bulanan',
          tanggalRenewal: 'Awal bulan',
          autoSyncToLogOps: true,
          keterangan: ''
        })}
        normalize={i =>
          i.siklusPembayaran === 'Tahunan'
            ? { ...i, biayaPerBulan: Math.round((Number(i.biayaPerTahun) || 0) / 12) }
            : { ...i, biayaPerTahun: (Number(i.biayaPerBulan) || 0) * 12 }
        }
        onChange={onChange}
      />
    </div>
  );
};
