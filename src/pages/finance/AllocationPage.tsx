import React, { useMemo, useState } from 'react';
import { LogPengeluaranOps, MonthlyOmzetDistribution, MutationRecord, Project } from '../../types';
import { Card, CardHeader, Stat, StatGrid } from '../../components/ui/Card';
import { calculateMonthlyOmzetDistributions } from '../../utils/calculator';
import { MatrixRow, MonthMatrix, YearSwitch, rp, rpSigned, useYears } from './financeShared';

interface AllocationPageProps {
  projects: Project[];
  expenses: LogPengeluaranOps[];
  mutations: MutationRecord[];
}

export const ALLOCATION = [
  { label: 'Operasional', pct: 50, note: 'Biaya event, kru, maintenance', className: 'bg-ink text-white' },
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

export const AllocationPage: React.FC<AllocationPageProps> = ({ projects, expenses, mutations }) => {
  const years = useYears(projects);
  const [year, setYear] = useState(new Date().getFullYear());
  const d: MonthlyOmzetDistribution[] = useMemo(() => calculateMonthlyOmzetDistributions(year, projects, expenses, mutations), [year, projects, expenses, mutations]);
  const col = (k: keyof MonthlyOmzetDistribution) => d.map(x => Number(x[k]) || 0);
  const total = (k: keyof MonthlyOmzetDistribution) => col(k).reduce((s, v) => s + v, 0);
  const currentMonth = year === new Date().getFullYear() ? new Date().getMonth() : undefined;
  const lastAvailable = d[currentMonth ?? 11]?.availableCash || 0;

  const rows: MatrixRow[] = [
    { section: true, label: 'Pendapatan', values: [] },
    { label: 'Nilai event', hint: 'Akrual — di bulan acara', values: col('pendapatanAkrual'), tone: 'muted' },
    { label: 'Kas masuk', hint: 'Dasar alokasi', values: col('kasMasukAktual'), tone: 'strong' },
    { section: true, label: 'Target alokasi dari kas masuk', values: [] },
    { label: 'Operasional · 50%', values: col('targetOperasional50') },
    { label: 'Gaji founder · 30%', values: col('targetGajiFounder30') },
    { label: 'Laba ditahan · 20%', values: col('targetLabaDitahan20') },
    { section: true, label: 'Beban (akrual)', values: [] },
    { label: 'HPP event', hint: 'Di bulan acara', values: col('hppAktual'), tone: 'out' },
    { label: 'Overhead kantor', values: col('biayaOperasionalAktual'), tone: 'out' },
    { label: 'Laba akrual', values: col('labaAkrual'), tone: 'strong' },
    { section: true, label: 'Arus kas', values: [] },
    { label: 'Kas keluar', hint: 'Semua pembayaran lunas', values: col('kasKeluarAktual'), tone: 'out' },
    { label: 'Net cash flow', hint: 'Kas masuk − kas keluar', values: col('netCashFlow'), tone: 'strong' },
    { section: true, label: 'Mutasi antar rekening', values: [] },
    { label: 'Diamankan ke escrow', values: col('escrowSecured'), tone: 'out' },
    { label: 'Dicairkan dari escrow', values: col('escrowReleased') },
    { label: 'Ditransfer ke rekening laba', values: col('labaDitahanAktual'), tone: 'out' },
    { label: 'Gaji founder dibayar', values: col('gajiFounderAktual'), tone: 'out' },
    { label: 'Kas operasional tersedia', hint: 'Saldo berjalan', values: col('availableCash'), total: d[11]?.availableCash || 0, tone: 'strong' }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <YearSwitch years={years} value={year} onChange={setYear} layoutId="alloc-year" />
        <p className="text-xs text-zinc-400">Semua alokasi dihitung dari kas yang benar-benar masuk, bukan nilai kontrak.</p>
      </div>

      <Card className="space-y-4 p-5 md:p-6">
        <div>
          <p className="eyebrow">Aturan pembagian</p>
          <p className="mt-2 font-serif text-xl text-zinc-900">
            Setiap rupiah yang masuk <span className="italic text-zinc-400">dibagi tiga.</span>
          </p>
        </div>
        <AllocationBar />
      </Card>

      <StatGrid columns={5}>
        <Stat label="Kas masuk" value={rp(total('kasMasukAktual'))} hint={String(year)} />
        <Stat label="Operasional 50%" value={rp(total('targetOperasional50'))} />
        <Stat label="Gaji founder 30%" value={rp(total('targetGajiFounder30'))} />
        <Stat label="Laba ditahan 20%" value={rp(total('targetLabaDitahan20'))} />
        <Stat label="Kas ops tersedia" value={rpSigned(lastAvailable)} hint={currentMonth !== undefined ? 'Saldo bulan ini' : 'Saldo akhir tahun'} tone={lastAvailable < 0 ? 'negative' : 'default'} />
      </StatGrid>

      <Card className="overflow-hidden">
        <CardHeader title="Matriks" accent="bulanan" description="Angka dalam kurung adalah uang keluar." />
        <MonthMatrix rows={rows} currentMonth={currentMonth} />
      </Card>
    </div>
  );
};
