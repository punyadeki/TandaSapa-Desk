import React, { useMemo, useState } from 'react';
import { Card, CardHeader } from '../../components/ui/Card';
import { BAGI, KeuanganData, rekapTahun } from '../../features/finance/rekap';
import { MatrixRow, MonthMatrix, YearSwitch, rp, useYears } from './financeShared';

interface FounderPageProps {
  data: KeuanganData;
}

const FOUNDERS = [
  { name: 'Deki', role: 'Managing Director · ops & sales', equity: 70, salaryShare: 60 },
  { name: 'Yoghi', role: 'Technical Director · backend & IT', equity: 30, salaryShare: 40 }
] as const;

export const FounderPage: React.FC<FounderPageProps> = ({ data }) => {
  const years = useYears(data.projects);
  const [year, setYear] = useState(new Date().getFullYear());
  const d = useMemo(() => rekapTahun(year, data), [year, data]);
  const bagian = (pct: number) => d.map(r => Math.round(r.dibagi * pct));
  const sum = (values: number[]) => values.reduce((s, v) => s + v, 0);
  const currentMonth = year === new Date().getFullYear() ? new Date().getMonth() : undefined;
  const salaryOf = (f: (typeof FOUNDERS)[number]) => bagian((BAGI.gaji * f.salaryShare) / 100);
  const profitOf = (f: (typeof FOUNDERS)[number]) => bagian((BAGI.laba * f.equity) / 100);

  const rows: MatrixRow[] = [
    { section: true, label: 'Gaji · 30% dari sisa', values: [] },
    { label: 'Budget gaji', values: bagian(BAGI.gaji), tone: 'muted' },
    ...FOUNDERS.map(f => ({ label: `${f.name} · ${f.salaryShare}%`, values: salaryOf(f) })),
    { section: true, label: 'Bagi hasil · 20% dari sisa (dibagi akhir tahun)', values: [] },
    { label: 'Laba ditahan', values: bagian(BAGI.laba), tone: 'muted' },
    ...FOUNDERS.map(f => ({ label: `Bagian ${f.name} · ${f.equity}%`, values: profitOf(f) })),
    { section: true, label: 'Take home pay', values: [] },
    ...FOUNDERS.map((f): MatrixRow => ({ label: f.name, values: salaryOf(f).map((v, i) => v + profitOf(f)[i]), tone: 'strong' }))
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <YearSwitch years={years} value={year} onChange={setYear} layoutId="founder-year" />
        <p className="text-xs text-zinc-400">Dihitung dari sisa setelah semua biaya, dari acara yang sudah selesai dan lunas. Laba ditahan dicairkan akhir tahun.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {FOUNDERS.map(f => {
          const salary = sum(salaryOf(f));
          const profit = sum(profitOf(f));
          const sisaShare = (f.salaryShare * 30 + f.equity * 20) / 100;
          return (
            <Card key={f.name} className="overflow-hidden">
              <div className="flex items-start justify-between gap-4 p-6">
                <div className="flex items-center gap-4">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ink font-serif text-lg text-white">{f.name[0]}</span>
                  <div>
                    <p className="font-serif text-2xl text-zinc-900">{f.name}</p>
                    <p className="text-xs text-zinc-400">{f.role}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="eyebrow !text-zinc-400">Saham</p>
                  <p className="font-serif text-2xl text-zinc-900">{f.equity}%</p>
                </div>
              </div>
              <dl className="divide-y divide-zinc-100 border-t border-zinc-100 text-sm">
                <Line label={`Gaji · ${f.salaryShare}% dari budget 30%`} value={rp(salary)} />
                <Line label={`Bagi hasil · ${f.equity}% dari laba ditahan 20%`} value={rp(profit)} />
                <div className="flex items-baseline justify-between bg-canvas/70 px-6 py-4">
                  <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-900">Take home {year}</dt>
                  <dd className="font-serif text-2xl text-zinc-900">{rp(salary + profit)}</dd>
                </div>
              </dl>
              <p className="px-6 pb-4 pt-2 text-[11px] text-zinc-400">Setara {sisaShare}% dari sisa setelah semua biaya.</p>
            </Card>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Rincian" accent="bulanan" />
        <MonthMatrix rows={rows} currentMonth={currentMonth} />
      </Card>
    </div>
  );
};

const Line: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex items-center justify-between px-6 py-3">
    <dt className="text-xs text-zinc-500">{label}</dt>
    <dd className="font-mono text-xs text-zinc-900">{value}</dd>
  </div>
);
