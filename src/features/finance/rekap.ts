import { IndividualCrewPayment, LogPengeluaranOps, MutationRecord, PayrollRecord, Project } from '../../types';
import { crewPayroll, directBudget } from '../../utils/hpp';
import { isCancelled, isProspect, isoToday } from '../../utils/status';

/**
 * Satu rekap untuk semua halaman keuangan.
 *   Laba  = nilai event + DP hangus − HPP − kelebihan biaya event − overhead (menurut bulan kejadiannya)
 *   Kas   = saldo buku mutasi (menurut tanggal uang bergerak)
 *   Bagi hasil = sisa setelah semua biaya, hanya dari event yang sudah selesai dan lunas; rugi ditutup dulu
 */
export const BAGI = { operasional: 0.5, gaji: 0.3, laba: 0.2 } as const;

export interface KeuanganData {
  projects: Project[];
  expenses: LogPengeluaranOps[];
  mutations: MutationRecord[];
  payrolls: PayrollRecord[];
  pettyCashFloat: number;
}

export type Account = 'ESCROW' | 'OPERASIONAL' | 'LABA' | 'PETTY CASH';

export interface RekapBulan {
  bulan: string; // YYYY-MM
  deal: number;
  event: number;
  nilaiEvent: number;
  dpHangus: number;
  hpp: number;
  lebihBiaya: number;
  overhead: number;
  laba: number;
  kasMasuk: number;
  kasKeluar: number;
  netKas: number;
  honorKru: number;
  utangHonor: number;
  talangan: number;
  escrowMasuk: number;
  escrowKeluar: number;
  labaDitransfer: number;
  gajiDibayar: number;
  saldoOperasional: number;
  /** Sisa bulan ini yang boleh dibagi 50/30/20 */
  dibagi: number;
}

/** Event yang sudah pasti: bukan prospek dan tidak batal */
export const isBooked = (p: Pick<Project, 'dealStatus'>) => !isProspect(p) && !isCancelled(p);

export function clientPayments(p: Project): { key: 'dp' | 'p1' | 'pf'; label: string; amount: number; date: string }[] {
  // Pembayaran tanpa tanggal tetap dihitung, memakai tanggal deal atau tanggal acara
  const date = (d?: string) => d || p.dealDate || p.eventDate || '';
  return [
    { key: 'dp' as const, label: 'DP', amount: p.dpAmount || 0, date: date(p.dpDate) },
    { key: 'p1' as const, label: 'Pelunasan', amount: p.pelunasan1Amount || 0, date: date(p.pelunasan1Date) },
    { key: 'pf' as const, label: 'Pelunasan akhir', amount: p.pelunasanFinalAmount || 0, date: date(p.pelunasanFinalDate) }
  ].filter(x => x.amount > 0);
}

const isPaid = (e: LogPengeluaranOps) => !e.status || e.status === 'Lunas';
const cashDate = (e: LogPengeluaranOps) => e.tanggalDiganti || e.tanggal || '';

/** Buku mutasi: transfer manual + pembayaran klien + pengeluaran lunas + gaji founder versi lama */
export function buildLedger({ projects, expenses, mutations, payrolls }: KeuanganData): MutationRecord[] {
  const rows: MutationRecord[] = [...mutations];
  projects.forEach(p =>
    clientPayments(p).forEach(x =>
      rows.push({ id: `auto-${x.key}-${p.id}`, tanggal: x.date, dariRekening: 'KLIEN', keRekening: 'OPERASIONAL', nominal: x.amount, kategori: 'Pembayaran klien', keterangan: `${x.label} · ${p.client}`, isAuto: true, projectId: p.id })
    )
  );
  expenses.filter(isPaid).forEach(e =>
    rows.push({
      id: `auto-exp-${e.id}`,
      tanggal: cashDate(e),
      dariRekening: e.dibayarOleh === 'Petty Cash' || e.dibayarOleh === 'Tim Lapangan' ? 'PETTY CASH' : 'OPERASIONAL',
      keRekening: 'PENGELUARAN OPS',
      nominal: e.nominal || 0,
      kategori: 'Pengeluaran',
      keterangan: e.deskripsi,
      isAuto: true
    })
  );
  payrolls
    .filter(p => p.status === 'Paid')
    .forEach(p =>
      rows.push({ id: `auto-pay-${p.id}`, tanggal: p.paymentDate || `${p.year}-${String(p.month).padStart(2, '0')}-28`, dariRekening: 'OPERASIONAL', keRekening: 'TIM INTERNAL', nominal: p.totalPayout, kategori: 'Gaji founder', keterangan: `Gaji ${p.personName}`, isAuto: true })
    );
  return rows.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
}

/** Saldo tiap rekening, sampai akhir bulan tertentu bila diisi */
export function accountBalances(ledger: MutationRecord[], pettyCashFloat: number, uptoMonth?: string): Record<Account, number> {
  const b: Record<Account, number> = { ESCROW: 0, OPERASIONAL: 0, LABA: 0, 'PETTY CASH': pettyCashFloat };
  ledger.forEach(m => {
    if (uptoMonth && (m.tanggal || '').slice(0, 7) > uptoMonth) return;
    if (m.dariRekening in b) b[m.dariRekening as Account] -= m.nominal || 0;
    if (m.keRekening in b) b[m.keRekening as Account] += m.nominal || 0;
  });
  return b;
}

const isFounderPay = (m: MutationRecord) => m.keRekening === 'TIM INTERNAL' && (m.kategori || '').toLowerCase().includes('gaji');
const nextMonth = (m: string) => {
  const [y, x] = m.split('-').map(Number);
  return x === 12 ? `${y + 1}-01` : `${y}-${String(x + 1).padStart(2, '0')}`;
};

/** Semua bulan dari catatan pertama sampai akhir `year`, supaya saldo dan rugi terbawa antar tahun */
export function rekapSemua(year: number, data: KeuanganData, today = isoToday()): RekapBulan[] {
  const { projects, expenses, pettyCashFloat } = data;
  const ledger = buildLedger(data);
  const booked = new Set(projects.filter(isBooked).map(p => p.id));
  const eventSpend = new Map<string, number>();
  expenses.forEach(e => {
    if (e.allocationType === 'PROJECT' && e.projectId) eventSpend.set(e.projectId, (eventSpend.get(e.projectId) || 0) + (e.nominal || 0));
  });

  const rows = new Map<string, RekapBulan>();
  const months = [...ledger.map(m => m.tanggal), ...projects.map(p => p.eventDate), ...projects.map(p => p.dealDate), ...expenses.map(e => e.tanggal)]
    .filter(d => /^\d{4}-\d{2}/.test(d || ''))
    .map(d => d.slice(0, 7));
  const first = months.reduce((a, b) => (b < a ? b : a), `${year}-01`);
  for (let m = `${first.slice(0, 4)}-01`; m <= `${year}-12`; m = nextMonth(m)) {
    rows.set(m, { bulan: m, deal: 0, event: 0, nilaiEvent: 0, dpHangus: 0, hpp: 0, lebihBiaya: 0, overhead: 0, laba: 0, kasMasuk: 0, kasKeluar: 0, netKas: 0, honorKru: 0, utangHonor: 0, talangan: 0, escrowMasuk: 0, escrowKeluar: 0, labaDitransfer: 0, gajiDibayar: 0, saldoOperasional: 0, dibagi: 0 });
  }
  const at = (date?: string) => rows.get((date || '').slice(0, 7));
  /** Sisa yang sudah nyata per bulan, dasar bagi hasil */
  const nyata = new Map<string, number>();
  const addNyata = (date: string | undefined, amount: number) => {
    if (date && date <= today) nyata.set(date.slice(0, 7), (nyata.get(date.slice(0, 7)) || 0) + amount);
  };

  projects.forEach(p => {
    if (!isProspect(p)) {
      const d = at(p.dealDate);
      if (d) d.deal++;
    }
    const payments = clientPayments(p);
    const lastPaid = payments.reduce((a, x) => (x.date > a ? x.date : a), '');
    if (isCancelled(p)) {
      const paid = payments.reduce((s, x) => s + x.amount, 0);
      const date = p.cancelledDate || lastPaid;
      const d = at(date);
      if (d) d.dpHangus += paid;
      addNyata(date, paid);
      return;
    }
    if (!isBooked(p) || !p.eventDate) return;
    const nilai = p.totalFinal || 0;
    const hpp = p.totalProductionCost || 0;
    const lebih = Math.max(0, (eventSpend.get(p.id) || 0) - directBudget(p));
    const d = at(p.eventDate);
    if (d) {
      d.event++;
      d.nilaiEvent += nilai;
      d.hpp += hpp;
      d.lebihBiaya += lebih;
      const honor = crewPayroll(p);
      d.honorKru += honor;
      if (p.eventDate <= today && p.crewPayrollStatus !== 'Paid') {
        const paid = (Object.values(p.crewPayments || {}) as IndividualCrewPayment[]).reduce((s, x) => s + (x?.status === 'Paid' ? x.amount || 0 : 0), 0);
        d.utangHonor += Math.max(0, honor - paid);
      }
    }
    // Bagi hasil menunggu acara selesai DAN lunas
    if ((p.sisaTagihanTotal || 0) <= 0) addNyata(p.eventDate > lastPaid ? p.eventDate : lastPaid, nilai - hpp - lebih);
  });

  expenses.forEach(e => {
    const d = at(e.tanggal);
    if (d && !isPaid(e)) d.talangan += e.nominal || 0;
    // Stok & alat sudah masuk HPP; biaya event masuk lewat HPP kecuali event-nya batal, dihapus atau belum deal
    const viaHpp = e.allocationType === 'STOCK' || e.allocationType === 'ASET' || (e.allocationType === 'PROJECT' && !!e.projectId && booked.has(e.projectId));
    if (viaHpp) return;
    if (d) d.overhead += e.nominal || 0;
    addNyata(e.tanggal, -(e.nominal || 0));
  });

  ledger.forEach(m => {
    const d = at(m.tanggal);
    if (!d) return;
    const n = m.nominal || 0;
    if (m.isAuto && m.dariRekening === 'KLIEN') d.kasMasuk += n;
    if (m.isAuto && m.keRekening === 'PENGELUARAN OPS') d.kasKeluar += n;
    if (m.keRekening === 'ESCROW') d.escrowMasuk += n;
    if (m.dariRekening === 'ESCROW') d.escrowKeluar += n;
    if (m.keRekening === 'LABA') d.labaDitransfer += n;
    if (isFounderPay(m)) d.gajiDibayar += n;
  });

  let rugi = 0;
  return Array.from(rows.values()).map(r => {
    r.laba = r.nilaiEvent + r.dpHangus - r.hpp - r.lebihBiaya - r.overhead;
    r.netKas = r.kasMasuk - r.kasKeluar;
    r.saldoOperasional = accountBalances(ledger, pettyCashFloat, r.bulan).OPERASIONAL;
    const sisa = rugi + (nyata.get(r.bulan) || 0);
    r.dibagi = Math.max(0, sisa);
    rugi = Math.min(0, sisa);
    return r;
  });
}

export const rekapTahun = (year: number, data: KeuanganData, today?: string) => rekapSemua(year, data, today).filter(r => r.bulan.startsWith(String(year)));

/** Bagi hasil yang belum ditransfer, dihitung sejak catatan pertama */
export function belumDibagi(data: KeuanganData, today = isoToday()): { gaji: number; laba: number } {
  const rows = rekapSemua(Number(today.slice(0, 4)), data, today).filter(r => r.bulan <= today.slice(0, 7));
  const sum = (f: (r: RekapBulan) => number) => rows.reduce((s, r) => s + f(r), 0);
  return {
    gaji: Math.max(0, Math.round(sum(r => r.dibagi) * BAGI.gaji) - sum(r => r.gajiDibayar)),
    laba: Math.max(0, Math.round(sum(r => r.dibagi) * BAGI.laba) - sum(r => r.labaDitransfer))
  };
}
