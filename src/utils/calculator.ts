import { Project, LogPengeluaranOps, MonthlyOmzetDistribution, MutationRecord, ProjectHppSnapshot, MasterPaket, PaymentStatus, IndividualCrewPayment } from '../types';
import { MASTER_ADDON_DATA, MASTER_PAKET_DATA, MASTER_CREW_RATES } from '../data/initialData';
import { PRICELIST_2026 } from '../data/pricelist';
import { isCancelled, isProspect, isoToday } from './status';

/** Confirmed events only: prospects aren't revenue yet and cancelled deals never will be */
const isBookedEvent = (p: Pick<Project, 'dealStatus'>) => !isProspect(p) && !isCancelled(p);
const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export function calculateMonthlyOmzetDistributions(
  year: number,
  projects: Project[],
  expenses: LogPengeluaranOps[] = [],
  manualMutations: MutationRecord[] = []
): MonthlyOmzetDistribution[] {
  const result: MonthlyOmzetDistribution[] = [];
  const bookedIds = new Set(projects.filter(isBookedEvent).map(p => p.id));
  
  for (let m = 1; m <= 12; m++) {
    const monthStr = `${year}-${String(m).padStart(2, '0')}`;
    const monthLabel = `${MONTH_NAMES[m - 1]} ${year}`;

    // 1. PENDAPATAN
    // Kas Masuk Aktual: All DP, Pelunasan1, PelunasanFinal that are paid IN THIS MONTH
    let kasMasukAktual = 0;
    
    // Pendapatan Akrual: Total event contract value if event is executed IN THIS MONTH
    let pendapatanAkrual = 0;
    let hppAktual = 0;

    projects.forEach(p => {
      // Cash Basis (Kas Masuk Aktual)
      if (p.dpDate && p.dpDate.startsWith(monthStr) && p.dpAmount) kasMasukAktual += p.dpAmount;
      if (p.pelunasan1Date && p.pelunasan1Date.startsWith(monthStr) && p.pelunasan1Amount) kasMasukAktual += p.pelunasan1Amount;
      if (p.pelunasanFinalDate && p.pelunasanFinalDate.startsWith(monthStr) && p.pelunasanFinalAmount) kasMasukAktual += p.pelunasanFinalAmount;

      // Accrual Basis (Event happens this month)
      if (p.eventDate && p.eventDate.startsWith(monthStr) && isBookedEvent(p)) {
        const metrics = calculateProjectMetrics(p);
        const totalNilai = metrics.totalFinal || p.totalFinal || (p.totalAwal || 0);
        pendapatanAkrual += totalNilai;
        hppAktual += (p.isManualHPP ? Number(p.totalProductionCost || 0) : metrics.totalProductionCost);
      }
    });

    // Paid expenses this month. Event-linked spending (crew honor, transport…) is the realisation of the
    // event's HPP, so it counts as cash out but is not added to the accrual cost a second time.
    const { overhead: biayaOperasionalAktual, cashOut: kasKeluarAktual } = splitPaidExpenses(expenses, monthStr, bookedIds);

    const totalPengeluaranAktual = hppAktual + biayaOperasionalAktual;

    // TARGET ALOKASI KAS (Berdasarkan Kas Masuk Aktual, BUKAN Nilai Kontrak)
    const targetOperasional50 = Math.round(kasMasukAktual * 0.50);
    const targetGajiFounder30 = Math.round(kasMasukAktual * 0.30);
    const targetLabaDitahan20 = Math.round(kasMasukAktual * 0.20);

    // CASH REALIZATION & AKRUAL
    const netCashFlow = kasMasukAktual - kasKeluarAktual;
    const labaAkrual = pendapatanAkrual - totalPengeluaranAktual;

    // ACTUAL TRANSFERS (Ledger Mutasi)
    let escrowSecured = 0;
    let escrowReleased = 0;
    let labaDitahanAktual = 0;
    let gajiFounderAktual = 0;

    (manualMutations || []).forEach(mut => {
      if (mut.tanggal && mut.tanggal.startsWith(monthStr)) {
        if (mut.keRekening === 'ESCROW') escrowSecured += (mut.nominal || 0);
        if (mut.dariRekening === 'ESCROW') escrowReleased += (mut.nominal || 0);
        if (mut.keRekening === 'LABA') labaDitahanAktual += (mut.nominal || 0);
        if (mut.keRekening === 'TIM INTERNAL' && mut.kategori && mut.kategori.toLowerCase().includes('gaji')) {
           gajiFounderAktual += (mut.nominal || 0);
        }
      }
    });

    result.push({
      bulan: monthStr,
      bulanLabel: monthLabel,
      pendapatanAkrual,
      kasMasukAktual,
      targetOperasional50,
      targetGajiFounder30,
      targetLabaDitahan20,
      hppAktual,
      biayaOperasionalAktual,
      totalPengeluaranAktual,
      kasKeluarAktual,
      netCashFlow,
      labaAkrual,
      escrowSecured,
      escrowReleased,
      labaDitahanAktual,
      gajiFounderAktual,
      availableCash: 0, // Dihitung kumulatif di bawah

      // Extras for founder splits
      gajiFounder1Deki: Math.round(targetGajiFounder30 * 0.60),
      gajiFounder2Yoghi: Math.round(targetGajiFounder30 * 0.40),
      profitShareDeki70: Math.round(targetLabaDitahan20 * 0.70),
      profitShareYoghi30: Math.round(targetLabaDitahan20 * 0.30),
    });
  }

  let runningOperasional = 0;
  result.forEach(r => {
    runningOperasional += r.kasMasukAktual;
    runningOperasional += r.escrowReleased;
    runningOperasional -= r.kasKeluarAktual;
    runningOperasional -= r.escrowSecured;
    runningOperasional -= r.labaDitahanAktual;
    runningOperasional -= r.gajiFounderAktual;
    
    r.availableCash = runningOperasional;
  });

  return result;
}

export function getStoredCrewRates(): any[] {
  try {
    const saved = localStorage.getItem('tandasapa_tracker_crew_rates_v11') || localStorage.getItem('tandasapa_tracker_crew_rates_v10');
    if (saved) return JSON.parse(saved);
  } catch(e) {}
  return MASTER_CREW_RATES;
}

export function getStoredAddonRates(): any[] {
  try {
    const saved = localStorage.getItem('tandasapa_tracker_addon_v9') || localStorage.getItem('tanda_sapa_master_addon');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch(e) {}
  return MASTER_ADDON_DATA;
}

export function getStoredPaket(): MasterPaket[] {
  try {
    const saved = localStorage.getItem('tandasapa_tracker_paket_v11') || localStorage.getItem('tanda_sapa_master_paket');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((p: any) => {
          const def = MASTER_PAKET_DATA.find(dp => dp.id === p.id || dp.namaPaket?.toLowerCase().trim() === p.namaPaket?.toLowerCase().trim());
          const totalHpp = (Number(p.hppBahan) || 0) + (Number(p.hppGajiSpv) || 0) + (Number(p.hppGajiCrew) || 0) + (Number(p.hppOps) || 0) + (Number(p.hppDepresiasi) || 0) + (Number(p.hppWaGateway) || 0) + (Number(p.hppBackend) || 0);
          if (totalHpp === 0 && def) {
            return {
              ...p,
              maxQuota: p.maxQuota || (p as any).kuotaDasar || def.maxQuota || 200,
              hppBahan: def.hppBahan,
              hppGajiSpv: def.hppGajiSpv,
              hppGajiCrew: def.hppGajiCrew,
              hppOps: def.hppOps,
              hppDepresiasi: def.hppDepresiasi,
              hppWaGateway: def.hppWaGateway,
            };
          }
          return {
            ...p,
            maxQuota: p.maxQuota || (p as any).kuotaDasar || def?.maxQuota || 200,
            hppBahan: p.hppBahan !== undefined && p.hppBahan !== null ? Number(p.hppBahan) : (def?.hppBahan ?? 40400),
            hppGajiSpv: p.hppGajiSpv !== undefined && p.hppGajiSpv !== null ? Number(p.hppGajiSpv) : (def?.hppGajiSpv ?? 450000),
            hppGajiCrew: p.hppGajiCrew !== undefined && p.hppGajiCrew !== null ? Number(p.hppGajiCrew) : (def?.hppGajiCrew ?? 250000),
            hppOps: p.hppOps !== undefined && p.hppOps !== null ? Number(p.hppOps) : (def?.hppOps ?? 225000),
            hppDepresiasi: p.hppDepresiasi !== undefined && p.hppDepresiasi !== null ? Number(p.hppDepresiasi) : (def?.hppDepresiasi ?? 320000),
            hppWaGateway: p.hppWaGateway !== undefined && p.hppWaGateway !== null ? Number(p.hppWaGateway) : (def?.hppWaGateway ?? 0),
          };
        });
      }
    }
  } catch(e) {}
  return MASTER_PAKET_DATA;
}

const isPremiumPackage = (name?: string) => name === 'Premium' || name === 'VIP Platinum' || name === 'Exclusive';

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

export function syncProductionMetrics(
  project: any,
  customPakets?: MasterPaket[],
  customCrewRates?: any[],
  customAddons?: any[]
): number {
  if (project?.hppSnapshot?.isLocked && typeof project.hppSnapshot.totalHpp === 'number') {
    return project.hppSnapshot.totalHpp;
  }
  const breakdown = getProjectHPPBreakdown(project, customPakets, customCrewRates, customAddons);
  return breakdown.reduce((sum, item) => sum + item.amount, 0);
}

export function calculateProjectCrewPayroll(project: any): number {
  if (project?.hppSnapshot?.isLocked && typeof project.hppSnapshot.totalCrewPayroll === 'number') {
    return project.hppSnapshot.totalCrewPayroll;
  }
  const breakdown = getProjectHPPBreakdown(project);
  const crewItems = breakdown.filter(b => b.label.startsWith('Gaji '));
  return crewItems.reduce((sum, item) => sum + item.amount, 0);
}

// -------------------------------------------------------------
// HISTORICAL SNAPSHOT GENERATOR & UNLOCKER
// -------------------------------------------------------------
export function createProjectHppSnapshot(
  project: any,
  lockedBy: string = 'Admin Finance',
  lockReason: string = 'Kunci Tarif Deal & Historis',
  customPakets?: MasterPaket[],
  customCrewRates?: any[],
  customAddons?: any[]
): ProjectHppSnapshot {
  // Sample current active rates and breakdown
  const tempProject = { ...project, hppSnapshot: undefined, isManualHPP: false };
  const breakdown = getDynamicHPPBreakdown(tempProject, customPakets, customCrewRates, customAddons);
  const totalHpp = breakdown.reduce((sum, item) => sum + item.amount, 0);
  const crewItems = breakdown.filter(b => b.label.startsWith('Gaji '));
  const totalCrewPayroll = crewItems.reduce((sum, item) => sum + item.amount, 0);

  const rates = (customCrewRates && customCrewRates.length > 0) ? customCrewRates : getStoredCrewRates();
  const getRate = (id: string, defaultFee: number) => {
    const rate = Array.isArray(rates) ? rates.find((r: any) => r.id === id) : null;
    return rate ? rate.feePerEvent : defaultFee;
  };

  const pakets = (customPakets && customPakets.length > 0) ? customPakets : getStoredPaket();
  const matchedPaket = Array.isArray(pakets) ? pakets.find((p: any) => 
    p.namaPaket && project.packageName && p.namaPaket.toLowerCase().trim() === project.packageName.toLowerCase().trim()
  ) : null;

  let baseCrewFee = getRate('cr4', 250000);
  if (matchedPaket?.hppGajiCrew !== undefined && matchedPaket.hppGajiCrew > 0) {
    baseCrewFee = matchedPaket.hppGajiCrew;
  } else if (project.packageName === 'Basic') {
    baseCrewFee = getRate('cr5', 160000);
  } else if (project.packageName === 'Premium' || project.packageName === 'VIP Platinum' || project.packageName === 'Exclusive') {
    baseCrewFee = getRate('cr4', 200000);
  }

  let baseSpvFee = getRate('cr1', 450000);
  if (matchedPaket?.hppGajiSpv !== undefined && matchedPaket.hppGajiSpv !== null) {
    baseSpvFee = matchedPaket.hppGajiSpv;
  } else if (project.packageName === 'Basic') {
    baseSpvFee = 0;
  } else if (project.packageName === 'Premium' || project.packageName === 'VIP Platinum' || project.packageName === 'Exclusive') {
    baseSpvFee = getRate('cr2', 550000);
  }

  let hppBahan = 40400;
  if (matchedPaket?.hppBahan !== undefined && matchedPaket.hppBahan !== null) {
    hppBahan = matchedPaket.hppBahan;
  } else if (project.packageName === 'Basic') {
    hppBahan = 0;
  } else if (project.packageName === 'Premium' || project.packageName === 'VIP Platinum' || project.packageName === 'Exclusive') {
    hppBahan = 86400;
  }

  let hppOps = 225000;
  if (matchedPaket?.hppOps !== undefined && matchedPaket.hppOps !== null) {
    hppOps = matchedPaket.hppOps;
  } else if (project.packageName === 'Basic') {
    hppOps = 110000;
  } else if (project.packageName === 'Premium' || project.packageName === 'VIP Platinum' || project.packageName === 'Exclusive') {
    hppOps = 320000;
  }

  let hppDepresiasi = 320000;
  if (matchedPaket?.hppDepresiasi !== undefined && matchedPaket.hppDepresiasi !== null) {
    hppDepresiasi = matchedPaket.hppDepresiasi;
  } else if (project.packageName === 'Basic') {
    hppDepresiasi = 0;
  } else if (project.packageName === 'Premium' || project.packageName === 'VIP Platinum' || project.packageName === 'Exclusive') {
    hppDepresiasi = 385000;
  }

  const isPremium = project.packageName === 'Premium' || project.packageName === 'VIP Platinum' || project.packageName === 'Exclusive' || project.upgradeRsvpManagement;
  const addonRates = getStoredAddonRates();
  const targetAddon = Array.isArray(addonRates) ? addonRates.find((a: any) => a.id === (isPremium ? 'a2' : 'a1')) : null;
  const defaultCost = isPremium ? 28100 : 27600;
  const costEkstraKuotaPerBlock = targetAddon && typeof targetAddon.hppPrice === 'number' && targetAddon.hppPrice > 0 ? targetAddon.hppPrice : defaultCost;

  return {
    isLocked: true,
    lockedAt: new Date().toISOString(),
    lockedBy,
    lockReason,
    snapshotRates: {
      spvBaseFee: baseSpvFee,
      spvOtRate: 100000,
      crewBaseFee: baseCrewFee,
      crewOtRate: 50000,
      teknisiFee: getRate('cr6', 200000),
      bahanHabisPakai: hppBahan,
      opsLapangan: hppOps,
      depresiasiAlat: hppDepresiasi,
      waGateway: matchedPaket?.hppWaGateway || 0,
      costEkstraKuotaPerBlock,
      costManualCall: 1000,
      extraDeviceCostPerUnit: 150000
    },
    breakdown,
    totalHpp,
    totalCrewPayroll
  };
}

export function unlockProjectHppSnapshot(project: any): any {
  if (!project.hppSnapshot) return project;
  return {
    ...project,
    hppSnapshot: {
      ...project.hppSnapshot,
      isLocked: false
    }
  };
}

export function getProjectHPPBreakdown(
  project: any,
  customPakets?: MasterPaket[],
  customCrewRates?: any[],
  customAddons?: any[]
): { label: string, amount: number }[] {
  // 1. IF PROJECT HAS A LOCKED HISTORICAL HPP SNAPSHOT -> RETURN FROZEN BREAKDOWN!
  if (project?.hppSnapshot?.isLocked && Array.isArray(project.hppSnapshot.breakdown) && project.hppSnapshot.breakdown.length > 0) {
    return project.hppSnapshot.breakdown;
  }
  return getDynamicHPPBreakdown(project, customPakets, customCrewRates, customAddons);
}

export function getDynamicHPPBreakdown(
  project: any,
  customPakets?: MasterPaket[],
  customCrewRates?: any[],
  customAddons?: any[]
): { label: string, amount: number }[] {
  const breakdown: { label: string, amount: number }[] = [];
  const rates = (customCrewRates && customCrewRates.length > 0) ? customCrewRates : getStoredCrewRates();
  const getRate = (id: string, defaultFee: number) => {
    const rate = Array.isArray(rates) ? rates.find((r: any) => r.id === id) : null;
    return rate ? rate.feePerEvent : defaultFee;
  };

  const pakets = (customPakets && customPakets.length > 0) ? customPakets : getStoredPaket();
  const matchedPaket = Array.isArray(pakets) ? pakets.find((p: any) => 
    p.namaPaket && project.packageName && p.namaPaket.toLowerCase().trim() === project.packageName.toLowerCase().trim()
  ) : null;
  
  // 1. Gaji Crew
  const baseScannerCount = Math.max(1, matchedPaket?.recipe?.operatorCount ?? 1);
  const targetScannerCount = Math.max(baseScannerCount + (project.extraDeviceQty || 0), 1);
  let crewNames = (project.picScans && project.picScans.length > 0) ? [...project.picScans] : [];
  if (crewNames.length < targetScannerCount) {
    crewNames = new Array(targetScannerCount).fill('Petugas');
  } else if (crewNames.length > targetScannerCount) {
    crewNames = crewNames.slice(0, targetScannerCount);
  }
  
  let baseCrewFee = getRate('cr4', 250000);
  if (matchedPaket?.hppGajiCrew !== undefined && matchedPaket.hppGajiCrew > 0) {
    baseCrewFee = matchedPaket.hppGajiCrew;
  } else if (project.packageName === 'Basic') {
    baseCrewFee = getRate('cr5', 160000);
  } else if (project.packageName === 'Premium' || project.packageName === 'VIP Platinum' || project.packageName === 'Exclusive') {
    baseCrewFee = getRate('cr4', 200000);
  }
  
  const operatorOtPerCrew = ((project.overtimeOperatorHours || 0) * 50000) / Math.max(1, crewNames.length);
  const totalCrewFee = crewNames.length * (baseCrewFee + operatorOtPerCrew);
  if (totalCrewFee > 0) {
    breakdown.push({ label: `Gaji Crew (${crewNames.length} Device/OP)`, amount: totalCrewFee });
  }

  // 2. Gaji SPV
  let baseSpvFee = getRate('cr1', 450000);
  if (matchedPaket?.hppGajiSpv !== undefined && matchedPaket.hppGajiSpv !== null) {
    baseSpvFee = matchedPaket.hppGajiSpv;
  } else if (project.packageName === 'Basic') {
    baseSpvFee = 0;
  } else if (project.packageName === 'Premium' || project.packageName === 'VIP Platinum' || project.packageName === 'Exclusive') {
    baseSpvFee = getRate('cr2', 550000);
  }
  
  const spvName = project.packageName === 'Basic' && baseSpvFee === 0 ? '-' : (project.picTandaSapa || 'Deki');
  const spvOtFee = ((project.overtimeSpvHours || 0) * 100000);
  if (spvName !== '-' && (baseSpvFee + spvOtFee) > 0) {
    breakdown.push({ label: 'Gaji SPV', amount: (baseSpvFee + spvOtFee) });
  }

  // 2b. Backend: guest data import, QR generation & invitation setup
  const hppBackend = Number(matchedPaket?.hppBackend) || 0;
  if (hppBackend > 0) {
    breakdown.push({ label: 'Gaji Backend (Data Tamu & QR)', amount: hppBackend });
  }

  // 3. Gaji Tambahan (Teknisi Khusus)
  const teknisiName = (project.picTeknisi && project.picTeknisi !== '-' && project.picTeknisi !== '') ? project.picTeknisi : null;
  if (teknisiName) {
    breakdown.push({ label: 'Gaji Tambahan (Teknisi)', amount: getRate('cr6', 200000) });
  }

  // 4. Bahan Habis Pakai (Sesuai Master Data Saat Ini)
  let hppBahan = 40400;
  if (matchedPaket?.hppBahan !== undefined && matchedPaket.hppBahan !== null) {
    hppBahan = matchedPaket.hppBahan;
  } else if (project.packageName === 'Basic') {
    hppBahan = 0;
  } else if (project.packageName === 'Premium' || project.packageName === 'VIP Platinum' || project.packageName === 'Exclusive') {
    hppBahan = 86400;
  }
  if (hppBahan > 0 || project.packageName !== 'Basic') {
    breakdown.push({ label: `Bahan Habis Pakai (${project.packageName || 'Standar'})`, amount: hppBahan });
  }

  // 5. Operasional Lapangan
  let hppOps = 225000;
  if (matchedPaket?.hppOps !== undefined && matchedPaket.hppOps !== null) {
    hppOps = matchedPaket.hppOps;
  } else if (project.packageName === 'Basic') {
    hppOps = 110000;
  } else if (project.packageName === 'Premium' || project.packageName === 'VIP Platinum' || project.packageName === 'Exclusive') {
    hppOps = 320000;
  }
  if (hppOps > 0) {
    breakdown.push({ label: `Operasional Lapangan`, amount: hppOps });
  }

  // 6. Depresiasi Alat
  let hppDepresiasi = 320000;
  if (matchedPaket?.hppDepresiasi !== undefined && matchedPaket.hppDepresiasi !== null) {
    hppDepresiasi = matchedPaket.hppDepresiasi;
  } else if (project.packageName === 'Basic') {
    hppDepresiasi = 0;
  } else if (project.packageName === 'Premium' || project.packageName === 'VIP Platinum' || project.packageName === 'Exclusive') {
    hppDepresiasi = 385000;
  }
  if (hppDepresiasi > 0) {
    breakdown.push({ label: `Depresiasi Alat`, amount: hppDepresiasi });
  }

  // 7. WA Gateway / RSVP
  let waGateway = 0;
  if (matchedPaket?.hppWaGateway !== undefined && matchedPaket.hppWaGateway > 0) {
    waGateway = matchedPaket.hppWaGateway;
  } else if (project.packageName !== 'Premium' && project.packageName !== 'VIP Platinum' && project.packageName !== 'Exclusive' && project.upgradeRsvpManagement) {
    waGateway = 150 * 700; // 105k base
  }
  if (waGateway > 0) {
    breakdown.push({ label: `WA Gateway / API RSVP`, amount: waGateway });
  }

  // 8. Cost Ekstra Kuota (Sesuai Master Add-on: Stiker Thermal + Kartu Nama Souvenir @Rp350 + Sistem)
  if (project.addonQuotaBlocks > 0) {
    const isPremium = project.packageName === 'Premium' || project.packageName === 'VIP Platinum' || project.packageName === 'Exclusive' || project.upgradeRsvpManagement;
    const addonRates = getStoredAddonRates();
    const targetAddon = Array.isArray(addonRates) ? addonRates.find((a: any) => a.id === (isPremium ? 'a2' : 'a1')) : null;
    const defaultCost = isPremium ? 28100 : 27600;
    const costPerBlock = targetAddon && typeof targetAddon.hppPrice === 'number' && targetAddon.hppPrice > 0 ? targetAddon.hppPrice : defaultCost;
    // Standard + RSVP: blok untuk tamu dalam kuota hanya menambah biaya pesan, bahan cetaknya sudah ada di HPP paket
    const coversAllGuests = !isPremiumPackage(project.packageName) && project.upgradeRsvpManagement && project.addonQuotaBlocks * 50 >= (project.guestCount || 0);
    const baseBlocks = coversAllGuests ? Math.min(project.addonQuotaBlocks, Math.ceil((project.baseQuota || 0) / 50)) : 0;
    const standardCost = Array.isArray(addonRates) ? Number(addonRates.find((a: any) => a.id === 'a1')?.hppPrice) || 27600 : 27600;
    const addonQuotaCost = (project.addonQuotaBlocks - baseBlocks) * costPerBlock + baseBlocks * Math.max(0, costPerBlock - standardCost);
    breakdown.push({ label: `Cost Ekstra Kuota (${project.addonQuotaBlocks * 50} Pax)`, amount: addonQuotaCost });
  }

  // 9. Manual Calls
  if (project.manualCallPraAcaraPrice > 0) {
    const qty = Math.round(project.manualCallPraAcaraPrice / PRICELIST_2026.manualCallPerGuest);
    breakdown.push({ label: 'Cost Manual Call Pra-Acara', amount: (qty * 1000) });
  }
  if (project.manualCallPascaAcaraPrice > 0) {
    const qty = Math.round(project.manualCallPascaAcaraPrice / PRICELIST_2026.manualCallPerGuest);
    breakdown.push({ label: 'Cost Manual Call Pasca-Acara', amount: (qty * 1000) });
  }

  // 10. Extra Device Cost
  if ((project.extraDeviceQty || 0) > 0) {
    breakdown.push({ label: `Cost ${project.extraDeviceQty} Extra Device (Ops/Amortisasi)`, amount: ((project.extraDeviceQty || 0) * 150000) });
  }

  return breakdown;
}

export function calculateProjectMetrics(
  project: any,
  customPakets?: MasterPaket[],
  customCrewRates?: any[],
  customAddons?: any[]
): any {
  const basePrice = Number(project.basePrice) || 0;
  const addonQuotaPrice = Number(project.addonQuotaPrice) || 0;
  const upgradeRsvpPrice = Number(project.upgradeRsvpPrice) || 0;
  const extraDevicePrice = Number(project.extraDevicePrice) || 0;
  const manualCallPraAcaraPrice = Number(project.manualCallPraAcaraPrice) || 0;
  const transportAccommodationPrice = Number(project.transportAccommodationPrice) || 0;
  const addonItem1Price = Number(project.addonItem1Price) || 0;
  const addonItem2Price = Number(project.addonItem2Price) || 0;
  
  const subtotalAwal = basePrice + addonQuotaPrice + upgradeRsvpPrice + extraDevicePrice + 
                       manualCallPraAcaraPrice + transportAccommodationPrice + addonItem1Price + addonItem2Price;
                       
  const discountValue = Number(project.discountValue) || 0;
  let discountAmount = 0;
  if (project.discountType === '%') {
    discountAmount = (subtotalAwal * discountValue) / 100;
  } else {
    discountAmount = discountValue;
  }
  
  const totalAwal = subtotalAwal - discountAmount;
  
  const overtimeSpvPrice = Number(project.overtimeSpvPrice) || 0;
  const overtimeOperatorPrice = Number(project.overtimeOperatorPrice) || 0;
  const manualCallPascaAcaraPrice = Number(project.manualCallPascaAcaraPrice) || 0;
  const addonItem3Price = Number(project.addonItem3Price) || 0;
  
  const biayaTambahanPascaAcara = overtimeSpvPrice + overtimeOperatorPrice + manualCallPascaAcaraPrice + addonItem3Price;
  
  const totalFinal = totalAwal + biayaTambahanPascaAcara;
  
  const dpAmount = Number(project.dpAmount) || 0;
  const pelunasan1Amount = Number(project.pelunasan1Amount) || 0;
  const sisaSebelumAcara = totalAwal - dpAmount - pelunasan1Amount;
  
  const pelunasanFinalAmount = Number(project.pelunasanFinalAmount) || 0;
  const sisaTagihanTotal = totalFinal - dpAmount - pelunasan1Amount - pelunasanFinalAmount;
  
  // Payment status is derived from the money actually received, never typed by hand
  const totalTerbayar = dpAmount + pelunasan1Amount + pelunasanFinalAmount;
  let paymentStatus: PaymentStatus = 'Belum Lunas';
  if (totalTerbayar > 0 && sisaTagihanTotal <= 0) paymentStatus = 'LUNAS FINAL';
  else if (totalTerbayar > 0 && sisaSebelumAcara <= 0) paymentStatus = biayaTambahanPascaAcara > 0 ? 'Sisa Tagihan Pasca Acara' : 'LUNAS (PRA-ACARA)';
  else if (totalTerbayar > 0) paymentStatus = 'DP Paid';

  const overheadAllocation = Number(project.overheadAllocation) || 0;
  const totalProductionCost = project.isManualHPP ? Number(project.totalProductionCost || 0) : syncProductionMetrics(project, customPakets, customCrewRates, customAddons);

  const netProfit = totalFinal - totalProductionCost - overheadAllocation;
  const profitMarginPct = totalFinal > 0 ? (netProfit / totalFinal) * 100 : 0;
  const totalCost = totalProductionCost + overheadAllocation;
  const roiPct = totalCost > 0 ? (netProfit / totalCost) * 100 : 0;
  const feasibilityStatus = netProfit > 0 ? 'LAYAK' : 'TIDAK LAYAK';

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
    profitMarginPct,
    roiPct,
    feasibilityStatus
  };
}

/** Paid ("Lunas") expenses of a month: office overhead vs. everything paid out (incl. event-linked costs) */
/**
 * Paid expenses in a month. Everything is cash out; in the accrual view event costs and stock purchases are
 * already represented by event HPP — unless the event is deleted, cancelled or still a prospect
 * (not in `bookedProjectIds`), in which case no HPP carries the cost and it counts as overhead.
 */
export function splitPaidExpenses(expenses: LogPengeluaranOps[], monthStr: string, bookedProjectIds?: Set<string>): { overhead: number; cashOut: number } {
  let overhead = 0;
  let cashOut = 0;
  expenses.forEach(e => {
    const date = e.tanggal || (e as any).tanggalBayar;
    if (!date || !date.startsWith(monthStr) || (e.status && e.status !== 'Lunas')) return;
    cashOut += e.nominal || 0;
    const carriedByHpp =
      e.allocationType === 'STOCK' ||
      (e.allocationType === 'PROJECT' && (!bookedProjectIds || (!!e.projectId && bookedProjectIds.has(e.projectId))));
    if (!carriedByHpp) overhead += e.nominal || 0;
  });
  return { overhead, cashOut };
}

export function calculateMonthlyFinancialReports(year: number, projects: any[], expenses: any[] = []): any[] {
  const result: any[] = [];
  const bookedIds = new Set(projects.filter(isBookedEvent).map(p => p.id));
  const today = isoToday();

  for (let m = 1; m <= 12; m++) {
    const monthStr = `${year}-${String(m).padStart(2, '0')}`;
    const monthLabel = `${MONTH_NAMES[m - 1]} ${year}`;

    let projectBaruDeal = 0;
    let projectEventTerlaksana = 0;
    let totalNilaiKontrakAkrual = 0;
    let totalKasMasukCashBasis = 0;
    let hppProyek = 0;
    let payrollPICAkrual = 0;
    let saldoUtangPIC = 0;
    let opsExpenses = 0;
    let saldoTalanganOwner = 0;

    projects.forEach(p => {
      // Deal this month
      if (p.dealDate && p.dealDate.startsWith(monthStr)) {
        projectBaruDeal++;
      }
      
      // Event this month (Akrual basis)
      if (p.eventDate && p.eventDate.startsWith(monthStr) && isBookedEvent(p)) {
        projectEventTerlaksana++;
        const metrics = calculateProjectMetrics(p);
        const contractVal = metrics.totalFinal || p.totalFinal || (p.totalAwal || 0);
        totalNilaiKontrakAkrual += contractVal;
        
        const projectHpp = p.isManualHPP ? Number(p.totalProductionCost || 0) : metrics.totalProductionCost;
        hppProyek += projectHpp;

        const payroll = calculateProjectCrewPayroll(p);
        payrollPICAkrual += payroll;

        // Honor still owed for events that already took place, net of per-slot payments made so far
        if (p.eventDate <= today && p.crewPayrollStatus !== 'Paid') {
          const paidSoFar = (Object.values(p.crewPayments || {}) as IndividualCrewPayment[]).reduce((s, x) => s + (x?.status === 'Paid' ? x.amount || 0 : 0), 0);
          saldoUtangPIC += Math.max(0, payroll - paidSoFar);
        }
      }

      // Kas masuk this month (Cash basis)
      if (p.dpDate && p.dpDate.startsWith(monthStr) && (p.dpAmount || 0) > 0) {
        totalKasMasukCashBasis += p.dpAmount;
      }
      if (p.pelunasan1Date && p.pelunasan1Date.startsWith(monthStr) && (p.pelunasan1Amount || 0) > 0) {
        totalKasMasukCashBasis += p.pelunasan1Amount;
      }
      if (p.pelunasanFinalDate && p.pelunasanFinalDate.startsWith(monthStr) && (p.pelunasanFinalAmount || 0) > 0) {
        totalKasMasukCashBasis += p.pelunasanFinalAmount;
      }
    });

    const split = splitPaidExpenses(expenses, monthStr, bookedIds);
    opsExpenses = split.overhead;
    const kasKeluar = split.cashOut;
    expenses.forEach(e => {
      const eDate = e.tanggal || (e as any).tanggalBayar;
      if (eDate && eDate.startsWith(monthStr) && e.status === 'Talangan - Belum Diganti') {
        saldoTalanganOwner += e.nominal || 0;
      }
    });

    // Accrual: event value − event HPP − office overhead. Cash: money in − money actually paid out.
    const totalPengeluaran = hppProyek + opsExpenses;
    const labaAkrual = totalNilaiKontrakAkrual - totalPengeluaran;
    const netCashFlow = totalKasMasukCashBasis - kasKeluar;
    const marginLabaBersihPct = totalNilaiKontrakAkrual > 0 ? (labaAkrual / totalNilaiKontrakAkrual) * 100 : 0;
    const rataLabaPerProject = projectEventTerlaksana > 0 ? labaAkrual / projectEventTerlaksana : 0;

    result.push({
      bulan: monthStr,
      bulanLabel: monthLabel,
      projectBaruDeal,
      projectEventTerlaksana,
      totalNilaiKontrakAkrual,
      totalKasMasukCashBasis,
      hppProyek,
      payrollPICAkrual,
      opsExpenses,
      totalPengeluaran,
      kasKeluar,
      labaAkrual,
      netCashFlow,
      marginLabaBersihPct: Math.round(marginLabaBersihPct * 10) / 10,
      rataLabaPerProject: Math.round(rataLabaPerProject),
      saldoUtangPIC,
      saldoTalanganOwner
    });
  }
  return result;
}

/** Normalises derived fields (years from dates, totals, payment status, HPP) on load */
export function healProjectData(p: Project): Project {
  const healed = { ...p };
  const yearOf = (d?: string) => {
    const yr = d && d.includes('-') ? parseInt(d.split('-')[0], 10) : NaN;
    return !isNaN(yr) && yr >= 2000 && yr <= 2100 ? yr : undefined;
  };
  healed.eventYear = yearOf(healed.eventDate) ?? healed.eventYear;
  healed.dpYear = yearOf(healed.dpDate) ?? healed.dpYear;
  return { ...healed, ...calculateProjectMetrics(healed) } as Project;
}

/**
 * Recalibrate any project to the master package specifications & HPP rates currently in effect.
 * Automatically locks the HPP snapshot cleanly.
 */
export function syncProjectToPackageCurrent(
  project: Project,
  customPakets?: MasterPaket[],
  customCrewRates?: any[],
  customAddons?: any[],
  /** Harga yang sudah disepakati klien tidak diubah, hanya HPP-nya */
  keepPrice = false
): Project {
  let updated = { ...project };
  const pakets = (customPakets && customPakets.length > 0) ? customPakets : getStoredPaket();
  const matchedPaket = Array.isArray(pakets) ? pakets.find((p: any) => 
    p.namaPaket && updated.packageName && p.namaPaket.toLowerCase().trim() === updated.packageName.toLowerCase().trim()
  ) : null;

  if (matchedPaket && !keepPrice) {
    updated.baseQuota = matchedPaket.maxQuota || updated.baseQuota;
    updated.basePrice = matchedPaket.harga || updated.basePrice;
    const guests = updated.guestCount || updated.baseQuota;
    const addons = customAddons && customAddons.length > 0 ? customAddons : getStoredAddonRates();
    const addonPrice = (id: string, fallback: number) => (Array.isArray(addons) && addons.find((x: any) => x.id === id)?.basePrice) || fallback;
    const quota = quotaAddon(
      { ...updated, guestCount: guests },
      { standard: addonPrice('a1', PRICELIST_2026.quotaBlockStandard), premium: addonPrice('a2', PRICELIST_2026.quotaBlockPremium) }
    );
    updated.addonQuotaBlocks = quota.blocks;
    updated.addonQuotaPrice = quota.price;
  }

  // Create fresh snapshot using current cost bases and automatically lock it cleanly
  const unlocked = { ...updated, hppSnapshot: undefined, isManualHPP: false };
  const freshSnapshot = createProjectHppSnapshot(
    unlocked,
    updated.picTandaSapa || 'Sistem (Sync Paket Saat Ini)',
    `Sinkronisasi Master Paket & HPP Saat Ini (${updated.packageName} ${updated.guestCount || updated.baseQuota} Pax)`,
    pakets,
    customCrewRates,
    customAddons
  );

  // Otomatis terkunci rapi:
  freshSnapshot.isLocked = true;
  updated.hppSnapshot = freshSnapshot;
  updated.isManualHPP = false;
  updated.totalProductionCost = freshSnapshot.totalHpp;

  const calculated = calculateProjectMetrics(updated, pakets, customCrewRates, customAddons);
  return { ...updated, ...calculated } as Project;
}

