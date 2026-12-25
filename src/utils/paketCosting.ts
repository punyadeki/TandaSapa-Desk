import { ConsumableStockItem, MasterBahanDanSubs, MasterCrewRate, MasterPaket, MasterPeralatan, PaketRecipe, CostingParams } from '../types';

/**
 * Package costing ("resep" HPP).
 *
 * Instead of typing HPP numbers by hand (which went stale and ended up as zeros), every package
 * describes what an event physically needs — crew, hours, prints per guest, WA messages, transport —
 * and the cost is derived from the live master data: rate card, consumable prices, asset
 * depreciation and monthly fixed costs.
 */

export const DEFAULT_COSTING_PARAMS: CostingParams = {
  targetEventsPerMonth: 4,
  mealCostPerPortion: 0,
  waCostPerMessage: 0,
  stickerUnitCost: 0,
  namecardUnitCost: 0
};

export const DEFAULT_RECIPES: Record<string, PaketRecipe> = {
  Basic: {
    spvCount: 0,
    spvRateId: 'cr1',
    operatorCount: 1,
    operatorRateId: 'cr5',
    baseShiftHours: 3,
    includeBackend: true,
    usesHardware: false,
    stickersPerGuest: 0,
    namecardsPerGuest: 0,
    waMessagesPerGuest: 0,
    transport: 0,
    mealsPerCrew: 1
  },
  Standard: {
    spvCount: 1,
    spvRateId: 'cr1',
    operatorCount: 1,
    operatorRateId: 'cr4',
    baseShiftHours: 3,
    includeBackend: true,
    usesHardware: true,
    stickersPerGuest: 2,
    namecardsPerGuest: 1,
    waMessagesPerGuest: 1,
    transport: 0,
    mealsPerCrew: 1
  },
  Premium: {
    spvCount: 1,
    spvRateId: 'cr2',
    operatorCount: 2,
    operatorRateId: 'cr4',
    baseShiftHours: 3,
    includeBackend: true,
    usesHardware: true,
    stickersPerGuest: 2,
    namecardsPerGuest: 1,
    waMessagesPerGuest: 2,
    transport: 0,
    mealsPerCrew: 2
  }
};

/** Rate card ids as stored in Firestore `master_data/crew_rates` */
export const RATE_IDS = {
  backend: 'cr3',
  teknisi: 'cr6'
} as const;

export function recipeFor(paket: Pick<MasterPaket, 'namaPaket' | 'recipe'>): PaketRecipe {
  return paket.recipe ?? DEFAULT_RECIPES[paket.namaPaket] ?? DEFAULT_RECIPES.Standard;
}

export interface CostingInputs {
  crewRates: MasterCrewRate[];
  peralatanList: MasterPeralatan[];
  bahanSubsList: MasterBahanDanSubs[];
  consumableStocks?: ConsumableStockItem[];
  params: CostingParams;
}

export interface UnitCosts {
  stickerUnit: number;
  namecardUnit: number;
  waPerMessage: number;
  mealPerPortion: number;
  depreciationPerMonth: number;
  depreciationPerEvent: number;
  fixedCostPerMonth: number;
  overheadPerEvent: number;
  rate: (id: string) => MasterCrewRate | undefined;
}

export function deriveUnitCosts({ crewRates, peralatanList, bahanSubsList, consumableStocks = [], params }: CostingInputs): UnitCosts {
  const unitFromStock = (kategori: ConsumableStockItem['kategori']) => {
    const item = consumableStocks.find(c => c.kategori === kategori && c.isiPerKemasan > 0 && c.hargaBeliPerKemasan > 0);
    return item ? item.hargaBeliPerKemasan / item.isiPerKemasan : undefined;
  };
  const events = Math.max(1, params.targetEventsPerMonth || 1);
  const depreciationPerMonth = peralatanList.reduce((s, a) => s + (Number(a.penyusutanPerBulan) || 0), 0);
  // Only recurring monthly costs are overhead; per-event costs are already in HPP
  const fixedCostPerMonth = bahanSubsList
    .filter(b => b.siklusPembayaran !== 'Per Event')
    .reduce((s, b) => s + (Number(b.biayaPerBulan) || 0), 0);

  return {
    stickerUnit: unitFromStock('Thermal Sticker') ?? params.stickerUnitCost,
    namecardUnit: unitFromStock('Kartu Nama') ?? params.namecardUnitCost,
    waPerMessage: params.waCostPerMessage,
    mealPerPortion: params.mealCostPerPortion,
    depreciationPerMonth,
    depreciationPerEvent: Math.round(depreciationPerMonth / events),
    fixedCostPerMonth,
    overheadPerEvent: Math.round(fixedCostPerMonth / events),
    rate: (id: string) => crewRates.find(r => r.id === id)
  };
}

export interface CostLine {
  key: 'hppGajiSpv' | 'hppGajiCrew' | 'hppBackend' | 'hppBahan' | 'hppWaGateway' | 'hppOps' | 'hppDepresiasi';
  label: string;
  amount: number;
  /** Human-readable formula, e.g. "1 × (Rp200.000 + 2 jam × Rp100.000)" */
  formula: string;
}

export interface PaketCosting {
  lines: CostLine[];
  totalHpp: number;
  /** Fee per operator (incl. overtime) — the calculator multiplies this by the number of active devices */
  operatorFeeEach: number;
  grossProfit: number;
  grossMarginPct: number;
  netProfit: number;
  netMarginPct: number;
  overheadPerEvent: number;
}

const rp = (n: number) => 'Rp' + Math.round(n).toLocaleString('id-ID');

export function computePaketCosting(paket: MasterPaket, units: UnitCosts): PaketCosting {
  const r = recipeFor(paket);
  const overtimeHours = Math.max(0, (paket.durationHours || r.baseShiftHours) - r.baseShiftHours);
  const guests = paket.maxQuota || 0;

  const spvRate = units.rate(r.spvRateId);
  const opRate = units.rate(r.operatorRateId);
  const backendRate = units.rate(RATE_IDS.backend);

  const spvEach = spvRate ? spvRate.feePerEvent + overtimeHours * spvRate.feeOvertimePerJam : 0;
  const opEach = opRate ? opRate.feePerEvent + overtimeHours * opRate.feeOvertimePerJam : 0;
  const otNote = (rate?: MasterCrewRate) => (overtimeHours > 0 && rate ? ` + ${overtimeHours} jam × ${rp(rate.feeOvertimePerJam)}` : '');
  const printPerGuest = r.stickersPerGuest * units.stickerUnit + r.namecardsPerGuest * units.namecardUnit;
  const crewTotal = r.spvCount + r.operatorCount;

  const lines: CostLine[] = [
    {
      key: 'hppGajiSpv',
      label: 'Gaji SPV',
      amount: r.spvCount * spvEach,
      formula: r.spvCount > 0 ? `${r.spvCount} × (${rp(spvRate?.feePerEvent || 0)}${otNote(spvRate)})` : 'Tanpa SPV'
    },
    {
      key: 'hppGajiCrew',
      label: 'Gaji operator',
      amount: r.operatorCount * opEach,
      formula: `${r.operatorCount} × (${rp(opRate?.feePerEvent || 0)}${otNote(opRate)})`
    },
    {
      key: 'hppBackend',
      label: 'Backend: data tamu, QR & undangan',
      amount: r.includeBackend ? backendRate?.feePerEvent || 0 : 0,
      formula: r.includeBackend ? `Rate card backend ${rp(backendRate?.feePerEvent || 0)}` : 'Tidak termasuk'
    },
    {
      key: 'hppBahan',
      label: 'Bahan cetak',
      amount: Math.round(guests * printPerGuest),
      formula:
        printPerGuest > 0
          ? `${guests} tamu × (${r.stickersPerGuest} stiker × ${rp(units.stickerUnit)} + ${r.namecardsPerGuest} kartu × ${rp(units.namecardUnit)})`
          : 'Tanpa cetak fisik'
    },
    {
      key: 'hppWaGateway',
      label: 'Pesan WhatsApp',
      amount: Math.round(guests * r.waMessagesPerGuest * units.waPerMessage),
      formula: r.waMessagesPerGuest > 0 ? `${guests} tamu × ${r.waMessagesPerGuest} pesan × ${rp(units.waPerMessage)}` : 'Tanpa WA blast'
    },
    {
      key: 'hppOps',
      label: 'Transport & konsumsi kru',
      amount: r.transport + crewTotal * r.mealsPerCrew * units.mealPerPortion,
      formula: `${rp(r.transport)} + ${crewTotal} kru × ${r.mealsPerCrew} porsi × ${rp(units.mealPerPortion)}`
    },
    {
      key: 'hppDepresiasi',
      label: 'Penyusutan alat',
      amount: r.usesHardware ? units.depreciationPerEvent : 0,
      formula: r.usesHardware ? `${rp(units.depreciationPerMonth)}/bulan ÷ target event` : 'Pakai laptop klien'
    }
  ];

  const totalHpp = lines.reduce((s, l) => s + l.amount, 0);
  const price = paket.harga || 0;
  const grossProfit = price - totalHpp;
  const netProfit = grossProfit - units.overheadPerEvent;
  return {
    lines,
    totalHpp,
    operatorFeeEach: opEach,
    grossProfit,
    grossMarginPct: price > 0 ? (grossProfit / price) * 100 : 0,
    netProfit,
    netMarginPct: price > 0 ? (netProfit / price) * 100 : 0,
    overheadPerEvent: units.overheadPerEvent
  };
}

/** Writes the derived numbers back onto the package so the project calculator & snapshots use them */
export function applyCosting(paket: MasterPaket, costing: PaketCosting): MasterPaket {
  const amount = (key: CostLine['key']) => costing.lines.find(l => l.key === key)?.amount ?? 0;
  const recipe = recipeFor(paket);
  return {
    ...paket,
    recipe,
    hppGajiSpv: amount('hppGajiSpv'),
    hppGajiCrew: costing.operatorFeeEach,
    hppBackend: amount('hppBackend'),
    hppBahan: amount('hppBahan'),
    hppWaGateway: amount('hppWaGateway'),
    hppOps: amount('hppOps'),
    hppDepresiasi: amount('hppDepresiasi')
  };
}
