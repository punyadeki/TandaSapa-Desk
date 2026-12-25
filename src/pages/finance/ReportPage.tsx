import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { LogPengeluaranOps, Project, ReportKeuanganBulanan } from '../../types';
import { Card, CardHeader, Stat, StatGrid } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Column, DataTable, Num } from '../../components/ui/DataTable';
import { ChartLegend, MonthlyBars } from '../../components/charts/MonthlyBars';
import { calculateMonthlyFinancialReports } from '../../utils/calculator';
import { CHART, MONTHS_SHORT, YearSwitch, downloadCsv, rp, rpSigned, useYears } from './financeShared';

interface ReportPageProps {
  projects: Project[];
  expenses: LogPengeluaranOps[];
}

export const ReportPage: React.FC<ReportPageProps> = ({ projects, expenses }) => {
  const years = useYears(projects);
  const [year, setYear] = useState(new Date().getFullYear());
  const rows: ReportKeuanganBulanan[] = useMemo(() => calculateMonthlyFinancialReports(year, projects, expenses), [year, projects, expenses]);
  const sum = (k: keyof ReportKeuanganBulanan) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const totals = {
    deal: sum('projectBaruDeal'),
    event: sum('projectEventTerlaksana'),
    kontrak: sum('totalNilaiKontrakAkrual'),
    kas: sum('totalKasMasukCashBasis'),
    hpp: sum('hppProyek'),
    ops: sum('opsExpenses'),
    keluar: sum('totalPengeluaran'),
    kasKeluar: sum('kasKeluar'),
    laba: sum('labaAkrual'),
    net: sum('netCashFlow'),
    utang: sum('saldoUtangPIC'),
    talangan: sum('saldoTalanganOwner')
  };
  const margin = totals.kontrak > 0 ? (totals.laba / totals.kontrak) * 100 : 0;
  const currentMonth = year === new Date().getFullYear() ? new Date().getMonth() : undefined;

  const columns: Column<ReportKeuanganBulanan>[] = [
    { key: 'bulan', header: 'Bulan', sticky: true, className: 'min-w-[120px]', render: (_, i) => <span className={i === currentMonth ? 'font-semibold text-zinc-900' : ''}>{MONTHS_SHORT[i]}</span>, footer: 'Total' },
    { key: 'deal', header: 'Deal', align: 'center', render: r => <Num tone={r.projectBaruDeal ? 'default' : 'muted'}>{r.projectBaruDeal || '—'}</Num>, footer: <Num strong>{totals.deal}</Num> },
    { key: 'event', header: 'Event', align: 'center', render: r => <Num tone={r.projectEventTerlaksana ? 'default' : 'muted'}>{r.projectEventTerlaksana || '—'}</Num>, footer: <Num strong>{totals.event}</Num> },
    { key: 'kontrak', header: 'Nilai event', align: 'right', render: r => <Cell v={r.totalNilaiKontrakAkrual} />, footer: <Num strong>{rp(totals.kontrak)}</Num> },
    { key: 'kas', header: 'Kas masuk', align: 'right', render: r => <Cell v={r.totalKasMasukCashBasis} />, footer: <Num strong>{rp(totals.kas)}</Num> },
    { key: 'hpp', header: 'HPP event', align: 'right', render: r => <Cell v={r.hppProyek} />, footer: <Num strong>{rp(totals.hpp)}</Num> },
    { key: 'ops', header: 'Overhead', align: 'right', render: r => <Cell v={r.opsExpenses} />, footer: <Num strong>{rp(totals.ops)}</Num> },
    { key: 'laba', header: 'Laba akrual', align: 'right', render: r => <Cell v={r.labaAkrual} signed />, footer: <Num strong tone={totals.laba < 0 ? 'negative' : 'default'}>{rpSigned(totals.laba)}</Num> },
    {
      key: 'margin',
      header: 'Margin',
      align: 'right',
      render: r => <Num tone={r.totalNilaiKontrakAkrual ? (r.marginLabaBersihPct < 0 ? 'negative' : 'default') : 'muted'}>{r.totalNilaiKontrakAkrual ? `${r.marginLabaBersihPct.toFixed(1)}%` : '—'}</Num>,
      footer: <Num strong>{margin.toFixed(1)}%</Num>
    },
    { key: 'kasKeluar', header: 'Kas keluar', align: 'right', render: r => <Cell v={r.kasKeluar} />, footer: <Num strong>{rp(totals.kasKeluar)}</Num> },
    { key: 'net', header: 'Net cash flow', align: 'right', render: r => <Cell v={r.netCashFlow} signed />, footer: <Num strong tone={totals.net < 0 ? 'negative' : 'default'}>{rpSigned(totals.net)}</Num> }
  ];

  const exportCsv = () =>
    downloadCsv(
      `laporan-keuangan-tandasapa-${year}.csv`,
      ['Bulan', 'Deal', 'Event', 'Nilai event', 'Kas masuk', 'HPP event', 'Honor kru', 'Overhead', 'Total beban', 'Laba akrual', 'Margin %', 'Kas keluar', 'Net cash flow', 'Utang honor kru', 'Talangan owner'],
      rows.map((r, i) => [
        `${MONTHS_SHORT[i]} ${year}`,
        r.projectBaruDeal,
        r.projectEventTerlaksana,
        r.totalNilaiKontrakAkrual,
        r.totalKasMasukCashBasis,
        r.hppProyek,
        r.payrollPICAkrual,
        r.opsExpenses,
        r.totalPengeluaran,
        r.labaAkrual,
        r.marginLabaBersihPct,
        r.kasKeluar,
        r.netCashFlow,
        r.saldoUtangPIC,
        r.saldoTalanganOwner
      ])
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <YearSwitch years={years} value={year} onChange={setYear} layoutId="report-year" />
        <div className="flex gap-2">
          <Button icon={Download} onClick={exportCsv}>
            Ekspor CSV
          </Button>
          <Button icon={Printer} onClick={() => window.print()}>
            Cetak
          </Button>
        </div>
      </div>

      <StatGrid columns={4}>
        <Stat label="Nilai event" value={rp(totals.kontrak)} hint={`${totals.event} event terlaksana · ${totals.deal} deal baru`} />
        <Stat label="Kas masuk" value={rp(totals.kas)} hint="DP & pelunasan yang diterima" />
        <Stat label="Laba akrual" value={rpSigned(totals.laba)} hint={`Margin ${margin.toFixed(1)}% · nilai event − HPP − overhead`} tone={totals.laba < 0 ? 'negative' : 'default'} />
        <Stat label="Net cash flow" value={rpSigned(totals.net)} hint={`Kas masuk − kas keluar ${rp(totals.kasKeluar)}`} tone={totals.net < 0 ? 'negative' : 'default'} />
      </StatGrid>

      {(totals.utang > 0 || totals.talangan > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {totals.utang > 0 && <Alert label="Honor kru belum dibayar" value={rp(totals.utang)} />}
          {totals.talangan > 0 && <Alert label="Talangan owner belum diganti" value={rp(totals.talangan)} />}
        </div>
      )}

      <Card>
        <CardHeader title="Kas masuk" accent="vs kas keluar" description={`Uang yang benar-benar diterima & dibayarkan per bulan, ${year}`} actions={<ChartLegend items={[{ label: 'Kas masuk', color: CHART.inflow }, { label: 'Kas keluar', color: CHART.outflow }]} />} />
        <div className="px-3 py-4 md:px-5">
          <MonthlyBars
            months={MONTHS_SHORT}
            highlightIndex={currentMonth}
            format={rp}
            series={[
              { key: 'in', label: 'Kas masuk', color: CHART.inflow, values: rows.map(r => r.totalKasMasukCashBasis) },
              { key: 'out', label: 'Kas keluar', color: CHART.outflow, values: rows.map(r => r.kasKeluar) }
            ]}
            extra={i => [
              { label: 'Net cash flow', value: rpSigned(rows[i].netCashFlow) },
              { label: 'Laba akrual', value: rpSigned(rows[i].labaAkrual) }
            ]}
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          title="Rincian"
          accent="bulanan"
          description="Laba akrual: nilai event di bulan acara − HPP event − overhead kantor. Net cash flow: kas masuk − semua pembayaran yang tercatat lunas."
        />
        <DataTable columns={columns} rows={rows} rowKey={r => r.bulan} dense rowClassName={r => (rows.indexOf(r) === currentMonth ? '!bg-zinc-50' : '')} />
      </Card>
    </div>
  );
};

const Cell: React.FC<{ v: number; signed?: boolean }> = ({ v, signed }) => (v === 0 ? <Num tone="muted">—</Num> : <Num tone={v < 0 ? 'negative' : 'default'}>{signed ? rpSigned(v) : rp(v)}</Num>);

const Alert: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3">
    <span className="text-xs text-amber-800">{label}</span>
    <span className="font-mono text-sm font-semibold text-amber-900">{value}</span>
  </div>
);
