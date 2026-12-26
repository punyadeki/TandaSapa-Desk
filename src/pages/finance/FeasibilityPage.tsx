import React, { useMemo, useState } from 'react';
import { CheckCircle2, TriangleAlert } from 'lucide-react';
import { ConsumableStockItem, CostingParams, MasterAddon, MasterBahanDanSubs, MasterCrewRate, MasterPaket, MasterPeralatan } from '../../types';
import { Card, CardHeader, Stat, StatGrid } from '../../components/ui/Card';
import { Column, DataTable, Num } from '../../components/ui/DataTable';
import { KeuanganData, isBooked, rekapTahun } from '../../features/finance/rekap';
import { deriveUnitCosts } from '../../utils/paketCosting';
import { computePaketCosting } from '../../utils/paketHpp';
import { YearSwitch, rp, rpSigned, useYears } from './financeShared';

interface FeasibilityPageProps {
  data: KeuanganData;
  addonList: MasterAddon[];
  equipment: MasterPeralatan[];
  fixedCosts: MasterBahanDanSubs[];
  paketList: MasterPaket[];
  crewRates: MasterCrewRate[];
  consumableStocks: ConsumableStockItem[];
  costingParams: CostingParams;
}

export const FeasibilityPage: React.FC<FeasibilityPageProps> = ({ data, addonList, equipment, fixedCosts, paketList, crewRates, consumableStocks, costingParams }) => {
  const { projects } = data;
  const years = useYears(projects);
  const [year, setYear] = useState(new Date().getFullYear());
  const units = useMemo(() => deriveUnitCosts({ crewRates, peralatanList: equipment, bahanSubsList: fixedCosts, consumableStocks, params: costingParams }), [crewRates, equipment, fixedCosts, consumableStocks, costingParams]);

  const report = useMemo(() => rekapTahun(year, data), [year, data]);
  const revenue = report.reduce((s, r) => s + r.nilaiEvent + r.dpHangus, 0);
  const hpp = report.reduce((s, r) => s + r.hpp + r.lebihBiaya, 0);
  const overhead = report.reduce((s, r) => s + r.overhead, 0);
  const profit = revenue - hpp - overhead;
  const rc = hpp + overhead > 0 ? revenue / (hpp + overhead) : 0;

  const events = projects.filter(p => p.eventYear === year && p.eventDate && isBooked(p));
  const avgContribution = events.length ? events.reduce((s, p) => s + ((p.totalFinal || 0) - (p.totalProductionCost || 0)), 0) / events.length : 0;
  const now = new Date();
  const monthsElapsed = year < now.getFullYear() ? 12 : year === now.getFullYear() ? now.getMonth() + 1 : 0;
  const eventsPerMonth = monthsElapsed ? events.filter(p => p.eventDate.slice(5, 7) <= String(monthsElapsed).padStart(2, '0')).length / monthsElapsed : 0;

  // Break-even: monthly fixed costs (office overhead) ÷ average contribution of one event
  const breakEven = avgContribution > 0 ? units.fixedCostPerMonth / avgContribution : 0;
  const investment = equipment.reduce((s, e) => s + (Number(e.total) || 0), 0);
  // Hanya bulan yang sudah berjalan; event yang baru dipesan belum menghasilkan apa-apa
  const monthlyProfit = monthsElapsed ? report.slice(0, monthsElapsed).reduce((s, r) => s + r.laba, 0) / monthsElapsed : 0;
  const payback = monthlyProfit > 0 ? investment / monthlyProfit : null;
  const feasible = rc > 1 && profit > 0;

  const packages = paketList.map(p => {
    const c = computePaketCosting(p, units, addonList);
    const used = events.filter(e => e.packageName === p.namaPaket);
    return { paket: p, costing: c, count: used.length, revenue: used.reduce((s, e) => s + (e.totalFinal || 0), 0) };
  });

  const columns: Column<(typeof packages)[number]>[] = [
    { key: 'name', header: 'Paket', render: r => <span className="font-medium text-zinc-900">{r.paket.namaPaket}</span> },
    { key: 'price', header: 'Harga', align: 'right', render: r => <Num>{rp(r.paket.harga)}</Num> },
    { key: 'hpp', header: 'HPP', align: 'right', render: r => <Num>{rp(r.costing.totalHpp)}</Num> },
    { key: 'contrib', header: 'Kontribusi', align: 'right', render: r => <Num>{rp(r.costing.grossProfit)}</Num> },
    { key: 'margin', header: 'Margin bersih', align: 'right', render: r => <Num tone={r.costing.netProfit < 0 ? 'negative' : 'default'}>{r.costing.netMarginPct.toFixed(1)}%</Num> },
    { key: 'bep', header: 'BEP / bulan', align: 'right', render: r => <Num>{r.costing.grossProfit > 0 ? `${(units.fixedCostPerMonth / r.costing.grossProfit).toFixed(1)} event` : '—'}</Num> },
    { key: 'count', header: `Terjual ${year}`, align: 'right', render: r => <Num tone={r.count ? 'default' : 'muted'}>{r.count ? `${r.count} · ${rp(r.revenue)}` : '—'}</Num> }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <YearSwitch years={years} value={year} onChange={setYear} layoutId="feas-year" />
        <p className="text-xs text-zinc-400">Basis akrual: nilai event di bulan acara, dikurangi HPP & overhead kantor.</p>
      </div>

      <Card className={`flex items-start gap-4 p-5 md:p-6 ${feasible ? '' : 'border-amber-200 bg-amber-50/40'}`}>
        {feasible ? <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-emerald-600" /> : <TriangleAlert className="mt-1 h-5 w-5 shrink-0 text-amber-600" />}
        <div>
          <p className="font-serif text-xl text-zinc-900">
            {revenue === 0 ? (
              <>
                Belum ada event <span className="italic text-zinc-400">di {year}.</span>
              </>
            ) : feasible ? (
              <>
                Usaha <span className="italic text-zinc-400">layak.</span>
              </>
            ) : (
              <>
                Belum menutup <span className="italic text-zinc-400">biaya.</span>
              </>
            )}
          </p>
          <p className="mt-1 max-w-2xl text-sm font-light text-zinc-500">
            Setiap Rp1 biaya menghasilkan Rp{rc.toFixed(2)} pendapatan. Titik impas tercapai di sekitar {breakEven ? breakEven.toFixed(1) : '—'} event per bulan; rata-rata saat ini{' '}
            {eventsPerMonth.toFixed(1)} event per bulan (target {costingParams.targetEventsPerMonth}).
          </p>
        </div>
      </Card>

      <StatGrid columns={4}>
        <Stat label="R/C ratio" value={rc ? rc.toFixed(2) : '—'} hint="> 1 berarti untung" tone={rc && rc < 1 ? 'negative' : 'default'} />
        <Stat label="Laba bersih" value={rpSigned(profit)} hint={revenue ? `Margin ${((profit / revenue) * 100).toFixed(1)}%` : '—'} tone={profit < 0 ? 'negative' : 'default'} />
        <Stat label="Titik impas" value={breakEven ? `${breakEven.toFixed(1)} event` : '—'} hint={`per bulan · biaya tetap ${rp(units.fixedCostPerMonth)}`} />
        <Stat label="Balik modal alat" value={payback ? `${payback.toFixed(1)} bln` : '—'} hint={`Investasi peralatan ${rp(investment)}`} />
      </StatGrid>

      <Card className="overflow-hidden">
        <CardHeader title="Profitabilitas" accent="per paket" description="Kontribusi = harga − HPP. Titik impas dihitung jika semua event memakai paket tersebut." />
        <DataTable columns={columns} rows={packages} rowKey={r => r.paket.id} />
      </Card>

      <Card className="grid gap-px overflow-hidden bg-zinc-200/80 md:grid-cols-3">
        {[
          { label: 'Pendapatan', value: revenue, note: `${events.length} event` },
          { label: 'HPP event', value: hpp, note: revenue ? `${((hpp / revenue) * 100).toFixed(0)}% dari pendapatan` : '' },
          { label: 'Overhead kantor', value: overhead, note: revenue ? `${((overhead / revenue) * 100).toFixed(0)}% dari pendapatan` : 'Catat biaya rutin di Pengeluaran' }
        ].map(x => (
          <div key={x.label} className="bg-white p-5">
            <p className="eyebrow !text-zinc-400">{x.label}</p>
            <p className="mt-2 font-serif text-xl text-zinc-900">{rp(x.value)}</p>
            <p className="mt-1 text-xs text-zinc-400">{x.note}</p>
          </div>
        ))}
      </Card>
    </div>
  );
};
