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

