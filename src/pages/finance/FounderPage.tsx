import React, { useMemo, useState } from 'react';
import { LogPengeluaranOps, MonthlyOmzetDistribution, MutationRecord, Project } from '../../types';
import { Card, CardHeader } from '../../components/ui/Card';
import { calculateMonthlyOmzetDistributions } from '../../utils/calculator';
import { MatrixRow, MonthMatrix, YearSwitch, rp, useYears } from './financeShared';

interface FounderPageProps {
  projects: Project[];
  expenses: LogPengeluaranOps[];
  mutations: MutationRecord[];
}

const FOUNDERS = [
  { name: 'Deki', role: 'Managing Director · ops & sales', equity: 70, salaryShare: 60, salaryKey: 'gajiFounder1Deki', profitKey: 'profitShareDeki70' },
  { name: 'Yoghi', role: 'Technical Director · backend & IT', equity: 30, salaryShare: 40, salaryKey: 'gajiFounder2Yoghi', profitKey: 'profitShareYoghi30' }
] as const;

export const FounderPage: React.FC<FounderPageProps> = ({ projects, expenses, mutations }) => {
  const years = useYears(projects);
  const [year, setYear] = useState(new Date().getFullYear());
  const d: MonthlyOmzetDistribution[] = useMemo(() => calculateMonthlyOmzetDistributions(year, projects, expenses, mutations), [year, projects, expenses, mutations]);
  const col = (k: keyof MonthlyOmzetDistribution) => d.map(x => Number(x[k]) || 0);
  const sum = (k: keyof MonthlyOmzetDistribution) => col(k).reduce((s, v) => s + v, 0);
  const currentMonth = year === new Date().getFullYear() ? new Date().getMonth() : undefined;

  const rows: MatrixRow[] = [
    { section: true, label: 'Gaji bulanan · 30% kas masuk', values: [] },
    { label: 'Budget gaji', values: col('targetGajiFounder30'), tone: 'muted' },
    { label: 'Deki · 60%', values: col('gajiFounder1Deki') },
    { label: 'Yoghi · 40%', values: col('gajiFounder2Yoghi') },
    { section: true, label: 'Bagi hasil · 20% kas masuk (dibagi akhir tahun)', values: [] },
    { label: 'Laba ditahan', values: col('targetLabaDitahan20'), tone: 'muted' },
    { label: 'Bagian Deki · 70%', values: col('profitShareDeki70') },
    { label: 'Bagian Yoghi · 30%', values: col('profitShareYoghi30') },
    { section: true, label: 'Take home pay', values: [] },
    { label: 'Deki', values: d.map(x => x.gajiFounder1Deki + x.profitShareDeki70), tone: 'strong' },
    { label: 'Yoghi', values: d.map(x => x.gajiFounder2Yoghi + x.profitShareYoghi30), tone: 'strong' }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <YearSwitch years={years} value={year} onChange={setYear} layoutId="founder-year" />
        <p className="text-xs text-zinc-400">Gaji diambil bulanan; bagi hasil laba ditahan dicairkan di akhir tahun.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {FOUNDERS.map(f => {
          const salary = sum(f.salaryKey);
          const profit = sum(f.profitKey);
          const omzetShare = (f.salaryShare * 30 + f.equity * 20) / 100;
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
              <p className="px-6 pb-4 pt-2 text-[11px] text-zinc-400">Setara {omzetShare}% dari total kas masuk.</p>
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
