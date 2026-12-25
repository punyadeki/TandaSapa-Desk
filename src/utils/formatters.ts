import { PRICELIST_2026 } from '../data/pricelist';
import { Project } from '../types';
import { isoToday } from './status';

export function formatCurrencyIDR(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(amount);
}

export function formatDate(dateString: string | undefined | null): string {
  if (!dateString) return '-';
  const str = String(dateString).trim();
  
  // Format standard ISO YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
  const matchIso = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (matchIso) {
    const [, yyyy, mm, dd] = matchIso;
    return `${dd.padStart(2, '0')}/${mm.padStart(2, '0')}/${yyyy}`;
  }

  // Format DD/MM/YYYY or DD-MM-YYYY
  const matchDmy = str.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (matchDmy) {
    const [, dd, mm, yyyy] = matchDmy;
    return `${dd.padStart(2, '0')}/${mm.padStart(2, '0')}/${yyyy}`;
  }

  try {
    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return str;
  }
}

// Convert Guestbook projects to the exact Tanda Sapa CSV format
export function exportProjectsToCSV(projects: Project[]): string {
  const exported = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  const header1 = exported + ',"TRACKER SERVICE TANDA SAPA — DEAL, ADD-ON/RSVP, PASCA ACARA, s.d PELUNASAN FINAL",,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,';
  const header2 = ',"Kolom kuning = isi manual. Kolom putih = otomatis terhitung. Biaya PASCA ACARA (overtime, manual call, item tambahan pasca acara) baru diisi SETELAH Hari-H dan otomatis masuk ke TOTAL FINAL & Pelunasan Final.",,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,';
  const header3 = ',DATA CLIENT,,,,,,,LAYANAN & PAKET,,,,,,ADD-ON PRA-ACARA & ITEM TAMBAHAN,,,,,,,,,,,,,PASCA ACARA (AKTUAL HARI-H),,,,,,,,KALKULASI HARGA (AWAL vs FINAL),,,,,,,PEMBAYARAN (DP / PELUNASAN 1 / PELUNASAN FINAL),,,,,,,,,,CHECKLIST SOP,,,,,,LAIN-LAIN,,,,,,,,,,,,,,,KALKULASI & INDIKATOR KELAYAKAN,,,,,';
  const header4 = 'Timestamp,No,Nama Client,Kontak (WA/No HP),"Tanggal Client Masuk (Deal)",Tanggal Event,Start Time,Venue,"WO / Organizer","Source of Client",Jenis Layanan,Paket,"Jenis RSVP (jika RSVP Saja)",Jumlah Tamu,"Kuota Dasar Paket (info)",Harga Dasar (Rp),"Add-on Kuota (blok 50 pax)",Add-on Kuota (Rp),"Upgrade RSVP Management (khusus Standard)",Upgrade RSVP (Rp),"Extra Device (Qty Unit)",Extra Device (Rp),"Manual Call (Qty Tamu) - Disepakati Pra-Acara","Manual Call (Rp) - Pra-Acara","Akomodasi & Transport Luar Kota (Rp)","Item Tambahan 1 - Deskripsi (Pra-Acara)","Item Tambahan 1 - Nominal (Rp)","Item Tambahan 2 - Deskripsi (Pra-Acara)","Item Tambahan 2 - Nominal (Rp)","Overtime SPV (Jam) — Aktual Hari-H",Overtime SPV (Rp),"Overtime Operator (Jam x Device) — Aktual Hari-H",Overtime Operator (Rp),"Manual Call (Qty Tamu) - Tambahan Saat Acara",Manual Call (Rp),"Item Tambahan 3 - Deskripsi (Pasca Acara)","Item Tambahan 3 - Nominal (Rp)","Subtotal Awal (Pra-Acara) (Rp)",Diskon Tipe,Diskon Nilai,Diskon (Rp),"TOTAL AWAL (Rp)","Biaya Tambahan Pasca Acara (Rp)","TOTAL FINAL (Rp)",Status Deal,DP Diterima (Rp),Tanggal DP,"Pelunasan 1 Diterima (Rp)","Tanggal Pelunasan 1","Sisa Sebelum Acara (Rp)","Pelunasan Final Diterima (Rp)","Tanggal Pelunasan Final","Sisa Tagihan Total (Rp)","Status Pembayaran","H-14 Data Client Diserahkan","H-10 Briefing & Demo","H-7 Konfirmasi Device/Crew","H-1 Briefing Akhir Crew","Hari-H Eksekusi Selesai","H+1 s/d 3 Laporan Terkirim",PIC Tanda Sapa,PIC SCAN 1,PIC SCAN 2,PIC SCAN 3,PIC SCAN 4,PIC SCAN 5,PIC SCAN 6,PIC SCAN 7,PIC SCAN 8,PIC SCAN 9,PIC SCAN 10,Status Sync,Catatan,Calendar ID,Catatan Event / Briefing,"Alokasi Overhead (Rp)","Total Biaya Produksi (Rp)","Net Profit (Rp)","Margin Profit (%)","ROI per Project (%)","Status Kelayakan"';

  const rows = projects.map(p => {
    const picScans = p.picScans || [];
    return [
      `"${p.timestamp || ''}"`,
      p.no || '',
      `"${(p.client || '').replace(/"/g, '""')}"`,
      `"${p.clientContact || ''}"`,
      `"${p.dealDate || ''}"`,
      `"${p.eventDate || ''}"`,
      `"${p.startTime || ''}"`,
      `"${(p.venue || '').replace(/"/g, '""')}"`,
      `"${(p.weddingOrganizer || '').replace(/"/g, '""')}"`,
      `"${(p.clientSource || '').replace(/"/g, '""')}"`,
      `"${p.serviceType || 'Paket Digital Guestbook'}"`,
      `"${p.packageName || 'Standard'}"`,
      `"${p.rsvpType || ''}"`,
      p.guestCount || 0,
      p.baseQuota || 200,
      p.basePrice || 0,
      p.addonQuotaBlocks || 0,
      p.addonQuotaPrice || 0,
      p.upgradeRsvpManagement ? 'Upgrade' : '',
      p.upgradeRsvpPrice || 0,
      p.extraDeviceQty || 0,
      p.extraDevicePrice || 0,
      p.manualCallPraAcaraQty || 0,
      p.manualCallPraAcaraPrice || 0,
      p.transportAccommodationPrice || 0,
      `"${(p.addonItem1Desc || '').replace(/"/g, '""')}"`,
      p.addonItem1Price || 0,
      `"${(p.addonItem2Desc || '').replace(/"/g, '""')}"`,
      p.addonItem2Price || 0,
      p.overtimeSpvHours || 0,
      p.overtimeSpvPrice || 0,
      p.overtimeOperatorHours || 0,
      p.overtimeOperatorPrice || 0,
      p.manualCallPascaAcaraQty || 0,
      p.manualCallPascaAcaraPrice || 0,
      `"${(p.addonItem3Desc || '').replace(/"/g, '""')}"`,
      p.addonItem3Price || 0,
      p.subtotalAwal || 0,
      `"${p.discountType || 'Rp'}"`,
      p.discountValue || 0,
      p.discountAmount || 0,
      p.totalAwal || 0,
      p.biayaTambahanPascaAcara || 0,
      p.totalFinal || 0,
      `"${p.dealStatus || 'Deal (Kontrak+DP)'}"`,
      p.dpAmount || 0,
      `"${p.dpDate || ''}"`,
      p.pelunasan1Amount || 0,
      `"${p.pelunasan1Date || ''}"`,
      p.sisaSebelumAcara || 0,
      p.pelunasanFinalAmount || 0,
      `"${p.pelunasanFinalDate || ''}"`,
      p.sisaTagihanTotal || 0,
      `"${p.paymentStatus || 'Belum Lunas'}"`,
      `"${p.sopHMin14DataClient || 'Pending'}"`,
      `"${p.sopHMin10BriefingDemo || 'Pending'}"`,
      `"${p.sopHMin7ConfirmDeviceCrew || 'Pending'}"`,
      `"${p.sopHMin1BriefingAkhirCrew || 'Pending'}"`,
      `"${p.sopHariHEksekusi || 'Pending'}"`,
      `"${p.sopHPlus1LaporanTerkirim || 'Pending'}"`,
      `"${p.picTandaSapa || ''}"`,
      `"${picScans[0] || ''}"`,
      `"${picScans[1] || ''}"`,
      `"${picScans[2] || ''}"`,
      `"${picScans[3] || ''}"`,
      `"${picScans[4] || ''}"`,
      `"${picScans[5] || ''}"`,
      `"${picScans[6] || ''}"`,
      `"${picScans[7] || ''}"`,
      `"${picScans[8] || ''}"`,
      `"${picScans[9] || ''}"`,
      `"${p.syncStatus || 'Synced'}"`,
      `"${(p.notes || '').replace(/"/g, '""')}"`,
      `"${p.calendarId || ''}"`,
      `"${(p.briefingNotes || '').replace(/"/g, '""')}"`,
      p.overheadAllocation || 0,
      p.totalProductionCost || 0,
      p.netProfit || 0,
      `"${p.profitMarginPct ? `${p.profitMarginPct.toFixed(1)}%` : '0%'}"`,
      `"${p.roiPct ? `${p.roiPct.toFixed(1)}%` : '0%'}"`,
      `"${p.feasibilityStatus || 'LAYAK'}"`
    ].join(',');
  });

  return [header1, header2, header3, header4, ...rows].join('\n');
}

// Parse user uploaded CSV or TSV pasted from Google Sheets
export function parseSpreadsheetText(text: string): Partial<Project>[] {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length === 0) return [];

  const results: Partial<Project>[] = [];
  const isTSV = lines[0].includes('\t');
  const delimiter = isTSV ? '\t' : ',';

  // Find header row or first data row
  let headerIndex = -1;
  for (let i = 0; i < Math.min(6, lines.length); i++) {
    const l = lines[i].toLowerCase();
    if (l.includes('nama client') || l.includes('client') || l.includes('venue') || l.includes('layanan')) {
      headerIndex = i;
      break;
    }
  }

  const startLine = headerIndex >= 0 ? headerIndex + 1 : 0;

  for (let i = startLine; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine || rawLine.replace(/[,;\t]/g, '').trim() === '') continue;

    // Handle quoted CSV split
    let cols: string[] = [];
    if (isTSV) {
      cols = rawLine.split('\t');
    } else {
      // Regex split for CSV handling quoted values
      const matches = rawLine.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g);
      if (matches) {
        cols = matches.map(m => m.replace(/^"|"$/g, '').trim());
      } else {
        cols = rawLine.split(',').map(c => c.replace(/^"|"$/g, '').trim());
      }
    }

    if (cols.length < 2) continue;

    const noVal = parseInt(cols[1] || `${i + 1}`, 10) || (i + 1);
    const clientName = cols[2] || cols[1] || `Klien ${noVal}`;
    if (!clientName || clientName === '') continue;

    const contact = cols[3] || '';
    const dealDate = cols[4] || isoToday();
    const eventDate = cols[5] || isoToday();
    const eventYear = parseInt(cols[5]?.split('-')[0] || cols[5]?.split(' ')[2] || '2027', 10) || 2027;
    const startTime = cols[6] || '13:00';
    const venue = cols[7] || 'Surabaya';
    
    let weddingOrganizer = '';
    let clientSource = 'Rekomendasi WO';
    let serviceType = 'Paket Digital Guestbook';
    let packageName = 'Standard';
    let guestCount = 350;
    let basePrice: number = PRICELIST_2026.packages.Standard.price;

    const col8IsService = (cols[8] || '').includes('Paket') || (cols[8] || '').includes('RSVP') || (cols[8] || '').includes('Custom') || (cols[8] || '').includes('Digital');
    if (col8IsService) {
      // Legacy CSV without WO and Source
      serviceType = (cols[8] as any) || 'Paket Digital Guestbook';
      packageName = (cols[9] as any) || 'Standard';
      guestCount = parseInt(cols[11]?.replace(/[^\d]/g, ''), 10) || 350;
      basePrice = parseInt(cols[13]?.replace(/[^\d]/g, ''), 10) || PRICELIST_2026.packages.Standard.price;
    } else {
      // Current CSV layout with WO and Source of Client
      weddingOrganizer = cols[8] || '';
      clientSource = cols[9] || 'Rekomendasi WO';
      serviceType = (cols[10] as any) || 'Paket Digital Guestbook';
      packageName = (cols[11] as any) || 'Standard';
      guestCount = parseInt(cols[13]?.replace(/[^\d]/g, ''), 10) || 350;
      basePrice = parseInt(cols[15]?.replace(/[^\d]/g, ''), 10) || PRICELIST_2026.packages.Standard.price;
    }

    const dpAmount = parseInt(cols[43]?.replace(/[^\d]/g, ''), 10) || 500000;
    const pelunasan1Amount = parseInt(cols[45]?.replace(/[^\d]/g, ''), 10) || 1000000;

    results.push({
      id: `imported-${Date.now()}-${i}`,
      no: noVal,
      client: clientName,
      clientContact: contact,
      dealDate,
      eventDate,
      eventYear,
      startTime,
      venue,
      weddingOrganizer,
      clientSource,
      serviceType: serviceType as any,
      packageName: packageName as any,
      guestCount,
      baseQuota: 200,
      basePrice,
      addonQuotaBlocks: 0,
      addonQuotaPrice: 0,
      upgradeRsvpManagement: false,
      upgradeRsvpPrice: 0,
      extraDeviceQty: 0,
      extraDevicePrice: 0,
      manualCallPraAcaraQty: 0,
      manualCallPraAcaraPrice: 0,
      transportAccommodationPrice: 0,
      addonItem1Price: 0,
      addonItem2Price: 0,
      overtimeSpvHours: 0,
      overtimeSpvPrice: 0,
      overtimeOperatorHours: 0,
      overtimeOperatorPrice: 0,
      manualCallPascaAcaraQty: 0,
      manualCallPascaAcaraPrice: 0,
      addonItem3Price: 0,
      subtotalAwal: basePrice,
      discountType: 'Rp',
      discountValue: 0,
      discountAmount: 0,
      totalAwal: basePrice,
      biayaTambahanPascaAcara: 0,
      totalFinal: basePrice,
      dealStatus: 'Deal (Kontrak+DP)',
      dpAmount,
      dpDate: dealDate,
      dpYear: parseInt(dealDate.split('-')[0], 10) || 2026,
      pelunasan1Amount,
      pelunasan1Date: eventDate,
      pelunasan1Year: eventYear,
      sisaSebelumAcara: 0,
      pelunasanFinalAmount: 0,
      pelunasanFinalDate: '',
      sisaTagihanTotal: 0,
      paymentStatus: 'LUNAS (PRA-ACARA)',
      sopHMin14DataClient: 'Pending',
      sopHMin10BriefingDemo: 'Pending',
      sopHMin7ConfirmDeviceCrew: 'Pending',
      sopHMin1BriefingAkhirCrew: 'Pending',
      sopHariHEksekusi: 'Pending',
      sopHPlus1LaporanTerkirim: 'Pending',
      picTandaSapa: 'Deki',
      picScans: [],
      syncStatus: 'Synced',
      overheadAllocation: Math.round(basePrice * 0.15),
      totalProductionCost: Math.round(basePrice * 0.4),
      netProfit: Math.round(basePrice * 0.45),
      profitMarginPct: 45,
      roiPct: 81,
      feasibilityStatus: 'LAYAK',
      code: `TS-${noVal.toString().padStart(3, '0')}`,
      title: `${clientName} (${serviceType})`,
      category: serviceType,
      lead: 'Deki'
    });
  }

  return results;
}
