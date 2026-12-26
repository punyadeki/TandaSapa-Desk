import { MasterAddon, MasterCrewRate, MasterPaket, Project } from '../types';
import { PESAN_WA } from '../data/pricelist';
import { HppLine, hppLines, layananWa, paketRates } from './hpp';
import { UnitCosts, recipeFor } from './paketCosting';

export interface CostLine extends HppLine {
  /** Human-readable formula, e.g. "1 × (Rp200.000 + 2 jam × Rp100.000)" */
  formula: string;
}

export interface PaketCosting {
  lines: CostLine[];
  totalHpp: number;
  grossProfit: number;
  grossMarginPct: number;
  netProfit: number;
  netMarginPct: number;
  overheadPerEvent: number;
}

const rp = (n: number) => 'Rp' + Math.round(n).toLocaleString('id-ID');

/** HPP satu paket pada kuota penuhnya, dengan rumus yang sama seperti HPP project */
export function computePaketCosting(paket: MasterPaket, units: UnitCosts, addonList: MasterAddon[] = []): PaketCosting {
  const r = recipeFor(paket);
  const rates = paketRates(paket, units, addonList);
  const guests = paket.maxQuota || 0;
  const overtime = Math.max(0, (paket.durationHours || r.baseShiftHours) - r.baseShiftHours);
  const contoh = { packageName: paket.namaPaket as Project['packageName'], guestCount: guests };
  const pesan = PESAN_WA[layananWa(contoh, !!rates.kirimWa)];
  const crew = (count: number, rate?: MasterCrewRate) =>
    `${count} × (${rp(rate?.feePerEvent || 0)}${overtime > 0 && rate ? ` + ${overtime} jam × ${rp(rate.feeOvertimePerJam)}` : ''})`;
  const formula: Partial<Record<HppLine['key'], string>> = {
    spv: crew(r.spvCount, units.rate(r.spvRateId)),
    crew: crew(rates.operatorCount ?? 1, units.rate(r.operatorRateId)),
    backend: 'Rate card backend',
    bahan: `${guests} tamu × (${r.stickersPerGuest} stiker × ${rp(units.stickerUnit)} + ${r.namecardsPerGuest} kartu × ${rp(units.namecardUnit)})`,
    wa: `${guests} tamu × ${pesan.toLocaleString('id-ID')} pesan × ${rp(units.waPerMessage)}`,
    ops: `${rp(r.transport)} + ${r.spvCount + r.operatorCount} kru × ${r.mealsPerCrew} porsi × ${rp(units.mealPerPortion)}`,
    depresiasi: `${rp(units.depreciationPerMonth)}/bulan ÷ target event`
  };
  const lines = hppLines(contoh, rates).map(l => ({ ...l, formula: formula[l.key] ?? '' }));
  const totalHpp = lines.reduce((s, l) => s + l.amount, 0);
  const price = paket.harga || 0;
  const grossProfit = price - totalHpp;
  const netProfit = grossProfit - units.overheadPerEvent;
  const pct = (n: number) => (price > 0 ? (n / price) * 100 : 0);
  return { lines, totalHpp, grossProfit, grossMarginPct: pct(grossProfit), netProfit, netMarginPct: pct(netProfit), overheadPerEvent: units.overheadPerEvent };
}

/** Salinan angka HPP di data paket, untuk tracker web versi lama yang masih membacanya */
export function applyCosting(paket: MasterPaket, costing: PaketCosting): MasterPaket {
  const amount = (key: HppLine['key']) => costing.lines.find(l => l.key === key)?.amount ?? 0;
  const recipe = recipeFor(paket);
  return {
    ...paket,
    recipe,
    hppGajiSpv: amount('spv'),
    hppGajiCrew: Math.round(amount('crew') / Math.max(1, recipe.operatorCount)),
    hppBackend: amount('backend'),
    hppBahan: amount('bahan'),
    hppWaGateway: amount('wa'),
    hppOps: amount('ops'),
    hppDepresiasi: amount('depresiasi')
  };
}
