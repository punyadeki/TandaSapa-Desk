import { PaymentStatus, Project } from '../types';
import { PRICELIST_2026 } from '../data/pricelist';
import { addonPrice, hppTotal, isPremiumPackage, lockRates, masterPaket, overheadPerEvent } from './hpp';

/**
 * Add-on kuota tamu sesuai pricelist: tamu di atas kuota paket ditagih per 50. Standard dengan Upgrade RSVP
 * ditagih untuk SELURUH tamu dengan tarif Premium, karena semua tamu menerima pesan RSVP.
 */
export function quotaAddon(
  p: { packageName?: string; guestCount?: number; baseQuota?: number; upgradeRsvpManagement?: boolean },
  rates: { standard: number; premium: number }
): { blocks: number; price: number; wholeGuestList: boolean } {
  const guests = p.guestCount || 0;
  const premium = isPremiumPackage(p.packageName);
  const wholeGuestList = !premium && Boolean(p.upgradeRsvpManagement);
  const pax = wholeGuestList ? guests : Math.max(0, guests - (p.baseQuota || 0));
  const blocks = Math.ceil(pax / PRICELIST_2026.quotaBlockPax);
  return { blocks, price: blocks * (premium || wholeGuestList ? rates.premium : rates.standard), wholeGuestList };
}

/** Device tambahan yang wajib menurut pricelist (1 device maks 300 tamu) */
export const requiredExtraDevices = (guests: number, baseDevices: number) =>
  Math.max(0, Math.ceil(guests / PRICELIST_2026.maxGuestsPerDevice) - Math.max(1, baseDevices));

/** Tagihan, sisa, status bayar, HPP dan laba satu project; semuanya turunan dari isi project */
export function calculateProjectMetrics(project: Partial<Project>) {
  const n = (v: unknown) => Number(v) || 0;
  const subtotalAwal =
    n(project.basePrice) +
    n(project.addonQuotaPrice) +
    n(project.upgradeRsvpPrice) +
    n(project.extraDevicePrice) +
    n(project.manualCallPraAcaraPrice) +
    n(project.transportAccommodationPrice) +
    n(project.addonItem1Price) +
    n(project.addonItem2Price);
  const discountAmount = project.discountType === '%' ? (subtotalAwal * n(project.discountValue)) / 100 : n(project.discountValue);
  const totalAwal = subtotalAwal - discountAmount;
  const biayaTambahanPascaAcara = n(project.overtimeSpvPrice) + n(project.overtimeOperatorPrice) + n(project.manualCallPascaAcaraPrice) + n(project.addonItem3Price);
  const totalFinal = totalAwal + biayaTambahanPascaAcara;

  const sisaSebelumAcara = totalAwal - n(project.dpAmount) - n(project.pelunasan1Amount);
  const totalTerbayar = n(project.dpAmount) + n(project.pelunasan1Amount) + n(project.pelunasanFinalAmount);
  const sisaTagihanTotal = totalFinal - totalTerbayar;

  // Payment status is derived from the money actually received, never typed by hand
  let paymentStatus: PaymentStatus = 'Belum Lunas';
  if (totalTerbayar > 0 && sisaTagihanTotal <= 0) paymentStatus = 'LUNAS FINAL';
  else if (totalTerbayar > 0 && sisaSebelumAcara <= 0) paymentStatus = biayaTambahanPascaAcara > 0 ? 'Sisa Tagihan Pasca Acara' : 'LUNAS (PRA-ACARA)';
  else if (totalTerbayar > 0) paymentStatus = 'DP Paid';

  const overheadAllocation = n(project.overheadAllocation);
  const totalProductionCost = hppTotal(project);
  const totalCost = totalProductionCost + overheadAllocation;
  const netProfit = totalFinal - totalCost;

  return {
    subtotalAwal,
    discountAmount,
    totalAwal,
    biayaTambahanPascaAcara,
    totalFinal,
    sisaSebelumAcara,
    sisaTagihanTotal,
    totalTerbayar,
    paymentStatus,
    totalProductionCost,
    overheadAllocation,
    netProfit,
    profitMarginPct: totalFinal > 0 ? (netProfit / totalFinal) * 100 : 0,
    roiPct: totalCost > 0 ? (netProfit / totalCost) * 100 : 0,
    feasibilityStatus: (netProfit > 0 ? 'LAYAK' : 'TIDAK LAYAK') as Project['feasibilityStatus']
  };
}

/** Normalises derived fields (years from dates, totals, payment status, HPP) on load */
export function healProjectData(p: Project): Project {
  const yearOf = (d?: string) => {
    const yr = d && d.includes('-') ? parseInt(d.split('-')[0], 10) : NaN;
    return !isNaN(yr) && yr >= 2000 && yr <= 2100 ? yr : undefined;
  };
  const healed = { ...p, eventYear: yearOf(p.eventDate) ?? p.eventYear, dpYear: yearOf(p.dpDate) ?? p.dpYear };
  return { ...healed, ...calculateProjectMetrics(healed) } as Project;
}

/** Samakan project dengan Master Data saat ini, lalu kunci tarifnya. `keepPrice`: harga yang sudah disepakati klien tidak diubah */
export function syncProjectToPackageCurrent(project: Project, keepPrice = false): Project {
  const updated: Project = { ...project, isManualHPP: false, overheadAllocation: overheadPerEvent() };
  const paket = masterPaket(project.packageName);
  if (paket && !keepPrice) {
    updated.baseQuota = paket.maxQuota || updated.baseQuota;
    updated.basePrice = paket.harga || updated.basePrice;
    const quota = quotaAddon(
      { ...updated, guestCount: updated.guestCount || updated.baseQuota },
      { standard: addonPrice('a1', PRICELIST_2026.quotaBlockStandard), premium: addonPrice('a2', PRICELIST_2026.quotaBlockPremium) }
    );
    updated.addonQuotaBlocks = quota.blocks;
    updated.addonQuotaPrice = quota.price;
  }
  updated.hppSnapshot = lockRates(updated, updated.picTandaSapa || 'Sistem', 'Disamakan dengan Master Data');
  return { ...updated, ...calculateProjectMetrics(updated) } as Project;
}
