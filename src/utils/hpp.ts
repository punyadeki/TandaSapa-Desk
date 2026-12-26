import { CostingParams, ConsumableStockItem, HppRates, MasterAddon, MasterBahanDanSubs, MasterCrewRate, MasterPaket, MasterPeralatan, Project, ProjectHppSnapshot } from '../types';
import { LayananWa, PESAN_WA, PRICELIST_2026 } from '../data/pricelist';
import { DEFAULT_COSTING_PARAMS, UnitCosts, deriveUnitCosts, recipeFor } from './paketCosting';

/**
 * Satu-satunya rumus HPP. HPP = tarif × jumlah.
 * Tarif berasal dari Master Data dan dikunci saat DP masuk; jumlah (tamu, device, lembur) selalu dari isi pesanan.
 */

interface MasterInputs {
  paketList: MasterPaket[];
  addonList: MasterAddon[];
  crewRates: MasterCrewRate[];
  peralatanList: MasterPeralatan[];
  bahanSubsList: MasterBahanDanSubs[];
  consumableStocks: ConsumableStockItem[];
  costingParams: CostingParams;
}

interface Master {
  paketList: MasterPaket[];
  addonList: MasterAddon[];
  units: UnitCosts;
}

const build = (m: MasterInputs): Master => ({
  paketList: m.paketList,
  addonList: m.addonList,
  units: deriveUnitCosts({ crewRates: m.crewRates, peralatanList: m.peralatanList, bahanSubsList: m.bahanSubsList, consumableStocks: m.consumableStocks, params: m.costingParams })
});

let master = build({ paketList: [], addonList: [], crewRates: [], peralatanList: [], bahanSubsList: [], consumableStocks: [], costingParams: DEFAULT_COSTING_PARAMS });

/** Dipasang App setiap kali Master Data berubah */
export const setMaster = (m: MasterInputs) => {
  master = build(m);
};

export const isPremiumPackage = (name?: string) => name === 'Premium';
const sameName = (a?: string, b?: string) => (a || '').toLowerCase().trim() === (b || '').toLowerCase().trim();
const isRsvpOnly = (p: Partial<Project>) => p.serviceType === 'RSVP Saja';

export type HppKey = 'spv' | 'crew' | 'backend' | 'teknisi' | 'bahan' | 'wa' | 'ops' | 'depresiasi' | 'manualCall' | 'extraDevice';
export interface HppLine {
  key: HppKey;
  label: string;
  amount: number;
}

/** Baris yang dibayar tunai untuk event itu sendiri; sisanya (bahan, WA, penyusutan) dibeli terpisah */
const DIRECT_KEYS: HppKey[] = ['spv', 'crew', 'backend', 'teknisi', 'ops', 'manualCall', 'extraDevice'];
const CREW_KEYS: HppKey[] = ['spv', 'crew', 'backend', 'teknisi'];

/** Tarif satu paket dari Master Data saat ini */
export function paketRates(paket: MasterPaket | undefined, units: UnitCosts, addonList: MasterAddon[] = []): HppRates {
  const r = recipeFor(paket ?? { namaPaket: 'Standard' });
  const overtime = Math.max(0, (paket?.durationHours || r.baseShiftHours) - r.baseShiftHours);
  const fee = (id: string) => {
    const rate = units.rate(id);
    return rate ? rate.feePerEvent + overtime * rate.feeOvertimePerJam : 0;
  };
  const addonHpp = (id: string) => Number(addonList.find(a => a.id === id)?.hppPrice) || 0;
  return {
    paket: paket?.namaPaket ?? '',
    spvBaseFee: r.spvCount * fee(r.spvRateId),
    spvOtRate: units.rate(r.spvRateId)?.feeOvertimePerJam || 0,
    crewBaseFee: fee(r.operatorRateId),
    crewOtRate: units.rate(r.operatorRateId)?.feeOvertimePerJam || 0,
    operatorCount: Math.max(1, r.operatorCount),
    backendFee: r.includeBackend ? units.rate('cr3')?.feePerEvent || 0 : 0,
    teknisiFee: units.rate('cr6')?.feePerEvent || 0,
    bahanPerTamu: r.stickersPerGuest * units.stickerUnit + r.namecardsPerGuest * units.namecardUnit,
    waPerPesan: units.waPerMessage,
    kirimWa: r.waMessagesPerGuest > 0,
    opsLapangan: r.transport + (r.spvCount + r.operatorCount) * r.mealsPerCrew * units.mealPerPortion,
    depresiasiAlat: r.usesHardware ? units.depreciationPerEvent : 0,
    costManualCall: addonHpp('a7'),
    extraDeviceCostPerUnit: addonHpp('a4')
  };
}

/** Tarif yang berlaku untuk satu project: yang terkunci bila ada, kalau tidak dari Master Data */
export function projectRates(p: Partial<Project>): HppRates {
  // Paket Custom / yang sudah dihapus dihitung dengan resep Standard
  const paket = master.paketList.find(x => sameName(x.namaPaket, p.packageName)) ?? master.paketList.find(x => x.namaPaket === 'Standard');
  const now = { ...paketRates(paket, master.units, master.addonList), paket: p.packageName };
  const snap = p.hppSnapshot;
  if (!snap?.isLocked || !snap.snapshotRates) return now;
  const locked = snap.snapshotRates;
  if (locked.paket !== undefined && !sameName(locked.paket, p.packageName)) return now;
  if (locked.bahanPerTamu !== undefined) return { ...now, ...locked };
  // Kunci dari versi lama: biaya bahan & WA belum per tamu, jadi dua itu memakai tarif sekarang
  const { spvBaseFee, spvOtRate, crewBaseFee, crewOtRate, teknisiFee, opsLapangan, depresiasiAlat, costManualCall, extraDeviceCostPerUnit } = locked;
  return {
    ...now,
    spvBaseFee,
    spvOtRate,
    crewBaseFee,
    crewOtRate,
    teknisiFee,
    opsLapangan,
    depresiasiAlat,
    costManualCall,
    extraDeviceCostPerUnit,
    backendFee: snap.breakdown?.find(b => b.label.startsWith('Gaji Backend'))?.amount ?? 0
  };
}

export function layananWa(p: Partial<Project>, kirimWa: boolean): LayananWa {
  const website = p.rsvpType !== 'WA';
  if (isRsvpOnly(p)) return website ? 'rsvpWebsite' : 'rsvpMandiri';
  if (isPremiumPackage(p.packageName) || p.upgradeRsvpManagement) return website ? 'rsvpWebsite' : 'rsvpWhatsapp';
  return kirimWa ? 'undangan' : 'tanpa';
}

/** Rincian HPP satu event; baris bernilai 0 tidak ditampilkan */
export function hppLines(p: Partial<Project>, r: HppRates = projectRates(p)): HppLine[] {
  const onSite = !isRsvpOnly(p);
  const guests = Number(p.guestCount) || Number(p.baseQuota) || 0;
  const extra = onSite ? Number(p.extraDeviceQty) || 0 : 0;
  const operators = (r.operatorCount ?? 1) + extra;
  const calls = [
    [p.manualCallPraAcaraQty, p.manualCallPraAcaraPrice],
    [p.manualCallPascaAcaraQty, p.manualCallPascaAcaraPrice]
  ].reduce((s, [qty, price]) => s + (Number(price) > 0 ? Number(qty) || Math.round(Number(price) / PRICELIST_2026.manualCallPerGuest) : 0), 0);
  const teknisi = onSite && !!p.picTeknisi && p.picTeknisi !== '-';
  const lines: HppLine[] = [
    { key: 'spv', label: 'Gaji SPV', amount: onSite ? r.spvBaseFee + (Number(p.overtimeSpvHours) || 0) * r.spvOtRate : 0 },
    { key: 'crew', label: `Gaji Crew (${operators} operator)`, amount: onSite ? operators * r.crewBaseFee + (Number(p.overtimeOperatorHours) || 0) * r.crewOtRate : 0 },
    { key: 'backend', label: 'Gaji Backend (Data Tamu & QR)', amount: r.backendFee ?? 0 },
    { key: 'teknisi', label: 'Gaji Tambahan (Teknisi)', amount: teknisi ? r.teknisiFee : 0 },
    { key: 'bahan', label: `Bahan cetak (${guests} tamu)`, amount: onSite ? guests * (r.bahanPerTamu ?? 0) : 0 },
    { key: 'wa', label: `Pesan WhatsApp (${guests} tamu)`, amount: guests * PESAN_WA[layananWa(p, !!r.kirimWa)] * (r.waPerPesan ?? 0) },
    { key: 'ops', label: 'Transport & konsumsi kru', amount: onSite ? r.opsLapangan : 0 },
    { key: 'extraDevice', label: `Extra device (${extra} set)`, amount: extra * r.extraDeviceCostPerUnit },
    { key: 'manualCall', label: `Manual call (${calls} tamu)`, amount: calls * r.costManualCall },
    { key: 'depresiasi', label: 'Penyusutan alat', amount: onSite ? r.depresiasiAlat : 0 }
  ];
  return lines.map(l => ({ ...l, amount: Math.round(l.amount) })).filter(l => l.amount > 0);
}

const sum = (lines: HppLine[], keys?: HppKey[]) => lines.reduce((s, l) => s + (!keys || keys.includes(l.key) ? l.amount : 0), 0);

export const hppTotal = (p: Partial<Project>) => (p.isManualHPP ? Number(p.totalProductionCost) || 0 : sum(hppLines(p)));
export const crewPayroll = (p: Partial<Project>) => sum(hppLines(p), CREW_KEYS);
/** Bagian HPP yang seharusnya muncul sebagai pengeluaran event ini (honor, transport, konsumsi, device) */
export const directBudget = (p: Partial<Project>) => (p.isManualHPP ? hppTotal(p) : sum(hppLines(p), DIRECT_KEYS));

/** Kunci tarif saat ini, supaya perubahan Master Data berikutnya tidak mengubah project yang sudah deal */
export function lockRates(p: Partial<Project>, lockedBy: string, lockReason: string): ProjectHppSnapshot {
  const fresh = { ...p, hppSnapshot: undefined };
  const snapshotRates = projectRates(fresh);
  const lines = hppLines(fresh, snapshotRates);
  return { isLocked: true, lockedAt: new Date().toISOString(), lockedBy, lockReason, snapshotRates, breakdown: lines.map(({ label, amount }) => ({ label, amount })), totalHpp: sum(lines), totalCrewPayroll: sum(lines, CREW_KEYS) };
}

export const overheadPerEvent = () => master.units.overheadPerEvent;
export const addonPrice = (id: string, fallback: number) => Number(master.addonList.find(a => a.id === id)?.basePrice) || fallback;
export const masterPaket = (name?: string) => master.paketList.find(x => sameName(x.namaPaket, name));
