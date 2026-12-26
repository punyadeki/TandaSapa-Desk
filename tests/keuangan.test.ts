import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateProjectMetrics, syncProjectToPackageCurrent } from '../src/utils/calculator';
import { crewPayroll, hppLines, hppTotal, lockRates, setMaster } from '../src/utils/hpp';
import { getCrewSlots } from '../src/features/crew/crewSlots';
import { KeuanganData, accountBalances, belumDibagi, buildLedger, rekapTahun } from '../src/features/finance/rekap';
import { heldClientFunds } from '../src/features/finance/funds';
import { deriveUnitCosts } from '../src/utils/paketCosting';
import { applyCosting, computePaketCosting } from '../src/utils/paketHpp';

// Semua angka di bawah contoh, bukan tarif asli
const resep = { spvCount: 1, spvRateId: 'cr1', operatorCount: 1, operatorRateId: 'cr4', baseShiftHours: 3, includeBackend: true, usesHardware: true, stickersPerGuest: 2, namecardsPerGuest: 1, waMessagesPerGuest: 1, transport: 60_000, mealsPerCrew: 1 };
const inputs = (wa = 100): any => ({
  paketList: [
    { id: 'p2', namaPaket: 'Standard', harga: 3_000_000, maxQuota: 300, durationHours: 3, recipe: resep },
    { id: 'p3', namaPaket: 'Premium', harga: 6_000_000, maxQuota: 400, durationHours: 5, recipe: { ...resep, operatorCount: 2, waMessagesPerGuest: 2 } }
  ],
  addonList: [{ id: 'a4', hppPrice: 90_000 }, { id: 'a7', hppPrice: 500 }],
  crewRates: [{ id: 'cr1', feePerEvent: 300_000, feeOvertimePerJam: 80_000 }, { id: 'cr3', feePerEvent: 70_000, feeOvertimePerJam: 0 }, { id: 'cr4', feePerEvent: 150_000, feeOvertimePerJam: 40_000 }, { id: 'cr6', feePerEvent: 110_000, feeOvertimePerJam: 0 }],
  peralatanList: [{ penyusutanPerBulan: 400_000 }],
  bahanSubsList: [{ biayaPerBulan: 800_000, siklusPembayaran: 'Bulanan' }],
  consumableStocks: [],
  costingParams: { targetEventsPerMonth: 4, mealCostPerPortion: 20_000, waCostPerMessage: wa, stickerUnitCost: 50, namecardUnitCost: 200 }
});
const TODAY = '2027-03-15';
const event = (o: any = {}): any => {
  const p = { id: 'e1', client: 'A', serviceType: 'Paket Digital Guestbook', packageName: 'Standard', guestCount: 300, baseQuota: 300, basePrice: 3_000_000, discountType: 'Rp', dealStatus: 'Deal (Kontrak+DP)', dealDate: '2026-12-01', eventDate: '2027-02-10', overheadAllocation: 0, ...o };
  return { ...p, ...calculateProjectMetrics(p) };
};
const lunas = { dpAmount: 600_000, dpDate: '2026-12-01', pelunasan1Amount: 2_400_000, pelunasan1Date: '2027-02-05' };
const data = (o: Partial<KeuanganData> = {}): KeuanganData => ({ projects: [], expenses: [], mutations: [], payrolls: [], pettyCashFloat: 0, ...o });
const biaya = (o: any): any => ({ id: Math.random().toString(), tanggal: '2027-02-10', deskripsi: 'x', nominal: 0, status: 'Lunas', dibayarOleh: 'Kas Kantor', allocationType: 'OVERHEAD', ...o });
const bulan = (d: KeuanganData, i: number, y = 2027) => rekapTahun(y, d, TODAY)[i];
// SPV 300 + operator 150 + backend 70 + bahan 300×300 + WA 300×1,26×100 + ops 60+2×20 + susut 100
const HPP = 300_000 + 150_000 + 70_000 + 90_000 + 37_800 + 100_000 + 100_000;

test.beforeEach(() => setMaster(inputs()));

test('HPP Standard = jumlah barisnya', () => assert.equal(hppTotal(event()), HPP));

test('tagihan, diskon, sisa dan status bayar', () => {
  assert.equal(event({ discountValue: 500_000, dpAmount: 500_000 }).sisaTagihanTotal, 2_000_000);
  assert.equal(event({ discountType: '%', discountValue: 10 }).totalFinal, 2_700_000);
  assert.equal(event({ dpAmount: 500_000 }).paymentStatus, 'DP Paid');
  assert.equal(event(lunas).paymentStatus, 'LUNAS FINAL');
});

test('kartu paket memakai rumus yang sama dengan project', () => {
  const m = inputs();
  const units = deriveUnitCosts({ crewRates: m.crewRates, peralatanList: m.peralatanList, bahanSubsList: m.bahanSubsList, params: m.costingParams });
  m.paketList.forEach((p: any) => {
    const c = computePaketCosting(p, units, m.addonList);
    assert.equal(c.totalHpp, hppTotal(event({ packageName: p.namaPaket, guestCount: p.maxQuota })));
    const s: any = applyCosting(p, c);
    assert.equal(s.hppGajiSpv + s.hppGajiCrew * p.recipe.operatorCount + s.hppBackend + s.hppBahan + s.hppWaGateway + s.hppOps + s.hppDepresiasi, c.totalHpp);
  });
});

test('tarif terkunci, jumlah tetap ikut isi pesanan', () => {
  const p = event({ extraDeviceQty: 2, extraDevicePrice: 2_000_000, dpAmount: 600_000 });
  p.hppSnapshot = lockRates(p, 'x', 'DP');
  // Extra device dikurangi dari 2 ke 1 setelah DP: satu operator dan satu device ikut hilang
  const kurang = event({ ...p, extraDeviceQty: 1 });
  assert.equal(kurang.totalProductionCost, p.totalProductionCost - 150_000 - 90_000);
  const lembur = event({ ...p, overtimeSpvHours: 2, overtimeSpvPrice: 300_000, overtimeOperatorHours: 2, overtimeOperatorPrice: 200_000 });
  assert.equal(lembur.netProfit - p.netProfit, 500_000 - 2 * 80_000 - 2 * 40_000);
  // Master naik: project terkunci tidak berubah, yang baru berubah
  setMaster(inputs(500));
  assert.equal(hppTotal(p), p.totalProductionCost);
  assert.ok(hppTotal({ ...p, hppSnapshot: undefined }) > p.totalProductionCost);
  // Ganti paket memakai tarif paket baru
  assert.equal(hppTotal({ ...p, packageName: 'Premium' }), hppTotal({ ...p, packageName: 'Premium', hppSnapshot: undefined }));
});

test('kunci dari versi lama tetap terbaca', () => {
  const p = event({ dpAmount: 600_000 });
  p.hppSnapshot = { isLocked: true, totalHpp: 1, totalCrewPayroll: 1, breakdown: [{ label: 'Gaji Backend (Data Tamu & QR)', amount: 60_000 }], snapshotRates: { spvBaseFee: 200_000, spvOtRate: 1, crewBaseFee: 100_000, crewOtRate: 1, teknisiFee: 1, opsLapangan: 50_000, depresiasiAlat: 10_000, costManualCall: 1, extraDeviceCostPerUnit: 1 } };
  assert.equal(hppTotal(p), 200_000 + 100_000 + 60_000 + 50_000 + 10_000 + 90_000 + 37_800);
});

test('honor kru = honor di HPP', () => {
  for (const o of [{}, { extraDeviceQty: 2 }, { packageName: 'Premium', guestCount: 400 }, { picTeknisi: 'T' }, { overtimeSpvHours: 3, overtimeOperatorHours: 4, extraDeviceQty: 1 }, { serviceType: 'RSVP Saja', packageName: 'Custom' }]) {
    const p = event(o);
    assert.equal(Math.round(getCrewSlots(p).reduce((s, x) => s + x.total, 0)), crewPayroll(p), JSON.stringify(o));
  }
});

test('RSVP: biaya ikut jumlah tamu dan jalurnya', () => {
  const rsvp = (o: any) => event({ serviceType: 'RSVP Saja', packageName: 'Custom', rsvpType: 'WA', ...o });
  assert.equal(hppTotal(rsvp({ guestCount: 100 })), 70_000 + 100 * 571);
  assert.equal(hppTotal(rsvp({ guestCount: 500 })), 70_000 + 500 * 571);
  const wa = (o: any) => hppLines(event(o)).find(l => l.key === 'wa')!.amount;
  assert.equal(wa({ upgradeRsvpManagement: true }), 300 * 263);
  assert.equal(wa({ upgradeRsvpManagement: true, rsvpType: 'WA' }), 300 * 498);
});

test('DP tidak dibagi sebelum acara selesai dan lunas', () => {
  const p = event({ eventDate: '2027-04-20', dpAmount: 600_000, dpDate: '2027-03-01' });
  assert.deepEqual(belumDibagi(data({ projects: [p] }), TODAY), { gaji: 0, laba: 0 });
  assert.equal(heldClientFunds([p], []).length, 1);
  // Sudah selesai tapi belum lunas: tetap belum dibagi
  assert.deepEqual(belumDibagi(data({ projects: [event({ dpAmount: 600_000, dpDate: '2027-01-01' })] }), TODAY), { gaji: 0, laba: 0 });
});

test('bagi hasil dari sisa setelah semua biaya; rugi ditutup dulu; yang sudah ditransfer dikurangi', () => {
  const rugi = biaya({ tanggal: '2027-01-05', nominal: 500_000 });
  const d = data({ projects: [event(lunas)], expenses: [rugi] });
  const sisa = 3_000_000 - HPP - 500_000;
  assert.equal(bulan(d, 1).dibagi, sisa);
  assert.deepEqual(belumDibagi(d, TODAY), { gaji: Math.round(sisa * 0.3), laba: Math.round(sisa * 0.2) });
  const transfer: any = { id: 'm', tanggal: '2027-03-01', dariRekening: 'OPERASIONAL', keRekening: 'TIM INTERNAL', kategori: 'Gaji founder', nominal: 100_000 };
  assert.equal(belumDibagi({ ...d, mutations: [transfer] }, TODAY).gaji, Math.round(sisa * 0.3) - 100_000);
});

test('saldo operasional terbawa antar tahun dan sama dengan buku rekening', () => {
  const d = data({ projects: [event(lunas)], expenses: [biaya({ nominal: 250_000 })] });
  assert.equal(bulan(d, 11, 2026).saldoOperasional, 600_000);
  assert.equal(bulan(d, 0).saldoOperasional, 600_000);
  assert.equal(bulan(d, 11).saldoOperasional, accountBalances(buildLedger(d), 0).OPERASIONAL);
  assert.equal(bulan(d, 11).saldoOperasional, 2_750_000);
});

test('DP klien batal menjadi pendapatan di bulan batal', () => {
  const d = data({ projects: [event({ dealStatus: 'Batal', dpAmount: 600_000, dpDate: '2026-12-01', cancelledDate: '2027-01-20' })] });
  assert.equal(bulan(d, 0).laba, 600_000);
  assert.equal(bulan(d, 1).nilaiEvent, 0);
});

test('biaya event: di dalam HPP tidak dihitung dua kali, lebihnya mengurangi laba', () => {
  const laba = (n: number) => bulan(data({ projects: [event(lunas)], expenses: [biaya({ allocationType: 'PROJECT', projectId: 'e1', nominal: n })] }), 1).laba;
  const anggaran = 300_000 + 150_000 + 70_000 + 100_000;
  assert.equal(laba(anggaran), 3_000_000 - HPP);
  assert.equal(laba(anggaran + 200_000), 3_000_000 - HPP - 200_000);
});

test('talangan mengurangi laba saat dibelanjakan dan kas saat diganti', () => {
  const t = { tanggal: '2027-01-10', nominal: 300_000, dibayarOleh: 'Deki' };
  const belum = data({ expenses: [biaya({ ...t, status: 'Talangan - Belum Diganti' })] });
  const sudah = data({ expenses: [biaya({ ...t, tanggalDiganti: '2027-02-02' })] });
  for (const d of [belum, sudah]) assert.equal(bulan(d, 0).laba, -300_000);
  assert.equal(bulan(belum, 0).kasKeluar, 0);
  assert.equal(bulan(sudah, 0).kasKeluar, 0);
  assert.equal(bulan(sudah, 1).kasKeluar, 300_000);
});

test('beli alat dan stok: kas keluar, bukan overhead', () => {
  for (const allocationType of ['ASET', 'STOCK']) {
    const r = bulan(data({ expenses: [biaya({ allocationType, nominal: 5_000_000 })] }), 1);
    assert.deepEqual([r.laba, r.kasKeluar], [0, 5_000_000]);
  }
});

test('pembayaran tanpa tanggal tetap masuk kas', () => {
  const d = data({ projects: [event({ dpAmount: 600_000, dpDate: '' })] });
  assert.equal(bulan(d, 11, 2026).kasMasuk, 600_000);
});

test('menyamakan dengan master tidak mengubah harga yang sudah deal', () => {
  const p = event({ basePrice: 2_500_000, dpAmount: 500_000 });
  assert.equal(syncProjectToPackageCurrent(p, true).basePrice, 2_500_000);
  assert.equal(syncProjectToPackageCurrent(p, true).overheadAllocation, 200_000);
  assert.equal(syncProjectToPackageCurrent(p).basePrice, 3_000_000);
});
