import React, { useMemo, useState } from 'react';
import { Card, CardHeader, Stat, StatGrid } from '../../components/ui/Card';
import { BAGI, KeuanganData, RekapBulan, rekapTahun } from '../../features/finance/rekap';
import { MatrixRow, MonthMatrix, YearSwitch, rp, rpSigned, useYears } from './financeShared';

interface AllocationPageProps {
  data: KeuanganData;
}

export const ALLOCATION = [
  { label: 'Kas operasional', pct: 50, note: 'Modal kerja & cadangan', className: 'bg-ink text-white' },
  { label: 'Gaji founder', pct: 30, note: 'Deki 60% · Yoghi 40%', className: 'bg-stone-500 text-white' },
  { label: 'Laba ditahan', pct: 20, note: 'Deki 70% · Yoghi 30%', className: 'bg-stone-300 text-zinc-900' }
];

/** The 50/30/20 split as a labelled bar */
export const AllocationBar: React.FC = () => (
  <div className="flex h-14 gap-0.5 overflow-hidden rounded-xl">
    {ALLOCATION.map(a => (
      <div key={a.label} className={`flex flex-col justify-center px-3 ${a.className}`} style={{ width: `${a.pct}%` }}>
        <span className="text-xs font-semibold">
          {a.pct}% <span className="font-normal opacity-80">{a.label}</span>
        </span>
        <span className="hidden truncate text-[10px] opacity-70 sm:block">{a.note}</span>
      </div>
    ))}
  </div>
);

export const AllocationPage: React.FC<AllocationPageProps> = ({ data }) => {
  const years = useYears(data.projects);
  const [year, setYear] = useState(new Date().getFullYear());
  const d = useMemo(() => rekapTahun(year, data), [year, data]);
  const col = (f: (r: RekapBulan) => number) => d.map(f);
  const total = (f: (r: RekapBulan) => number) => col(f).reduce((s, v) => s + v, 0);
  const currentMonth = year === new Date().getFullYear() ? new Date().getMonth() : undefined;
  const saldo = d[currentMonth ?? 11]?.saldoOperasional || 0;
  const jatah = (pct: number) => (r: RekapBulan) => Math.round(r.dibagi * pct);

  const rows: MatrixRow[] = [
    { section: true, label: 'Laba menurut bulan acara', values: [] },
    { label: 'Nilai event', hint: 'Termasuk DP hangus', values: col(r => r.nilaiEvent + r.dpHangus) },
    { label: 'HPP event', values: col(r => r.hpp), tone: 'out' },
    { label: 'Biaya event di atas HPP', values: col(r => r.lebihBiaya), tone: 'out' },
    { label: 'Overhead kantor', values: col(r => r.overhead), tone: 'out' },
    { label: 'Laba', values: col(r => r.laba), tone: 'strong' },
    { section: true, label: 'Bagi hasil', values: [] },
    { label: 'Sisa yang bisa dibagi', hint: 'Acara selesai & lunas, rugi sudah ditutup', values: col(r => r.dibagi), tone: 'strong' },
    { label: 'Kas operasional · 50%', values: col(jatah(BAGI.operasional)) },
    { label: 'Gaji founder · 30%', values: col(jatah(BAGI.gaji)) },
    { label: 'Laba ditahan · 20%', values: col(jatah(BAGI.laba)) },
    { section: true, label: 'Arus kas', values: [] },
    { label: 'Kas masuk', values: col(r => r.kasMasuk) },
    { label: 'Kas keluar', hint: 'Semua pembayaran yang sudah keluar', values: col(r => r.kasKeluar), tone: 'out' },
    { label: 'Net cash flow', values: col(r => r.netKas), tone: 'strong' },
    { section: true, label: 'Mutasi antar rekening', values: [] },
    { label: 'Diamankan ke escrow', values: col(r => r.escrowMasuk), tone: 'out' },
    { label: 'Dicairkan dari escrow', values: col(r => r.escrowKeluar) },
    { label: 'Ditransfer ke rekening laba', values: col(r => r.labaDitransfer), tone: 'out' },
    { label: 'Gaji founder dibayar', values: col(r => r.gajiDibayar), tone: 'out' },
    { label: 'Saldo rekening operasional', hint: 'Sama dengan halaman Rekening', values: col(r => r.saldoOperasional), total: d[11]?.saldoOperasional || 0, tone: 'strong' }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <YearSwitch years={years} value={year} onChange={setYear} layoutId="alloc-year" />
        <p className="text-xs text-zinc-400">Yang dibagi adalah sisa setelah semua biaya, dari acara yang sudah selesai dan lunas.</p>
      </div>

      <Card className="space-y-4 p-5 md:p-6">
        <div>
          <p className="eyebrow">Aturan pembagian</p>
          <p className="mt-2 font-serif text-xl text-zinc-900">
            Sisa setelah semua biaya <span className="italic text-zinc-400">dibagi tiga.</span>
          </p>
        </div>
        <AllocationBar />
      </Card>

      <StatGrid columns={5}>
        <Stat label="Sisa yang bisa dibagi" value={rp(total(r => r.dibagi))} hint={String(year)} />
        <Stat label="Kas operasional 50%" value={rp(total(jatah(BAGI.operasional)))} />
        <Stat label="Gaji founder 30%" value={rp(total(jatah(BAGI.gaji)))} />
        <Stat label="Laba ditahan 20%" value={rp(total(jatah(BAGI.laba)))} />
        <Stat label="Saldo operasional" value={rpSigned(saldo)} hint={currentMonth !== undefined ? 'Bulan ini' : 'Akhir tahun'} tone={saldo < 0 ? 'negative' : 'default'} />
      </StatGrid>

      <Card className="overflow-hidden">
        <CardHeader title="Matriks" accent="bulanan" description="Angka dalam kurung adalah uang keluar." />
        <MonthMatrix rows={rows} currentMonth={currentMonth} />
      </Card>
    </div>
  );
};
