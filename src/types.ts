export type DealStatus = 'Deal (Kontrak+DP)' | 'Deal (Lunas)' | 'Follow Up' | 'Pitching' | 'Completed' | 'Lost' | 'Draft';
export type PaymentStatus = 'LUNAS (PRA-ACARA)' | 'LUNAS FINAL' | 'DP Paid' | 'Belum Lunas' | 'Sisa Tagihan Pasca Acara';
export type SOPStatus = 'Pending' | 'On Progress' | 'Done';
export type FeasibilityStatus = 'LAYAK' | 'RUGI' | 'MARGIN TIPIS';

export type UserRole = string;

export type AppFeature = 
  | 'view_dashboard'
  | 'view_spreadsheet'
  | 'view_invoice'
  | 'view_crew_payroll'
  | 'view_log_ops'
  | 'view_financial_reports'
  | 'view_cashflow_escrow'
  | 'view_feasibility'
  | 'view_sop'
  | 'view_master_data'
  | 'view_timeline'
  | 'view_settings'
  | 'view_audit_trail'
  | 'delete_row'
  | 'manage_users';

export interface RoleConfig {
  id: string;
  name: string;
  permissions: AppFeature[];
}

export interface AppUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status?: 'Active' | 'Suspended';
  phone?: string;
  avatar?: string;
  lastLogin?: string;
  createdAt?: string;
}

export type AuditAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'IMPORT';

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  action: AuditAction;
  entityType: 'PROJECT' | 'EXPENSE' | 'PAYROLL' | 'OTHER';
  entityId: string;
  details: string;
  /** Google account that wrote the entry, verified by firestore.rules (entries from before the cloud trail have none) */
  email?: string;
}

export interface ManpowerAssignment {
  staffId: string;
  staffName: string;
  role: string;
  fee: number;
  paidStatus: 'Unpaid' | 'Paid';
}

// -------------------------------------------------------------
// TABLE 1: TRACKER CLIENT (The Main CRUD & Source of Truth)
// -------------------------------------------------------------
export interface Project {
  id: string;
  no: number;
  timestamp?: string;
  
  // 1. DATA CLIENT
  client: string; // Nama Client (e.g. Putri & Aldi)
  clientContact: string; // Kontak WA / No HP
  dealDate: string; // Tanggal Client Masuk (Deal) YYYY-MM-DD
  eventDate: string; // Tanggal Event YYYY-MM-DD
  eventYear: number; // 2026 | 2027 | 2028
  startTime: string; // e.g. 13:00 / 18:30
  venue: string; // e.g. SBY / Grand City Ballroom / Pakuwon Imperial
  weddingOrganizer?: string; // Nama Wedding Organizer / Event Organizer (e.g. "Neyra Organizer", "Project Art", "Tanpa WO")
  clientSource?: string; // Source of Client / Sumber Klien (e.g. "Rekomendasi WO", "Instagram", "Bridestory", "TikTok", "Direct Client", "Vendor Rekanan")
  
  // 2. LAYANAN & PAKET
  serviceType: 'Paket Digital Guestbook' | 'RSVP Saja' | 'Digital Guestbook + RSVP' | 'Custom / Exclusive VIP';
  packageName: 'Standard' | 'Premium' | 'Basic' | 'Custom' | 'Exclusive' | 'VIP Platinum';
  rsvpType?: string; // e.g. 'RSVP Saja (Web & WA Broadcast)'
  guestCount: number; // Jumlah Tamu (e.g. 350 pax)
  baseQuota: number; // Kuota Dasar Paket (e.g. 200 pax)
  basePrice: number; // Harga Dasar (Rp, e.g. 3.500.000)
  
  // 3. ADD-ON PRA-ACARA & ITEM TAMBAHAN
  addonQuotaBlocks: number; // Add-on Kuota (blok 50 pax)
  addonQuotaPrice: number; // Add-on Kuota (Rp, e.g. 600.000)
  upgradeRsvpManagement: boolean; // Upgrade RSVP Management (khusus Standard)
  upgradeRsvpPrice: number; // Upgrade RSVP (Rp, e.g. 500.000)
  extraDeviceQty: number; // Extra Device (Qty Unit Device/Scanner)
  extraDevicePrice: number; // Extra Device (Rp, e.g. 1.000.000)
  manualCallPraAcaraQty: number; // Manual Call (Qty Tamu) - Disepakati Pra-Acara
  manualCallPraAcaraPrice: number; // Manual Call (Rp) - Pra-Acara
  transportAccommodationPrice: number; // Akomodasi & Transport Luar Kota (Rp)
  addonItem1Desc?: string; // Item Tambahan 1 - Deskripsi (Pra-Acara)
  addonItem1Price: number; // Item Tambahan 1 - Nominal (Rp)
  addonItem2Desc?: string; // Item Tambahan 2 - Deskripsi (Pra-Acara)
  addonItem2Price: number; // Item Tambahan 2 - Nominal (Rp)
  
  // 4. PASCA ACARA (AKTUAL HARI-H)
  overtimeSpvHours: number; // Overtime SPV (Jam) — Aktual Hari-H
  overtimeSpvPrice: number; // Overtime SPV (Rp)
  overtimeOperatorHours: number; // Overtime Operator (Jam x Device) — Aktual Hari-H
  overtimeOperatorPrice: number; // Overtime Operator (Rp)
  manualCallPascaAcaraQty: number; // Manual Call (Qty Tamu) - Tambahan Saat Acara
  manualCallPascaAcaraPrice: number; // Manual Call (Rp)
  addonItem3Desc?: string; // Item Tambahan 3 - Deskripsi (Pasca Acara)
  addonItem3Price: number; // Item Tambahan 3 - Nominal (Rp)
  
  // 5. KALKULASI HARGA (AWAL vs FINAL)
  subtotalAwal: number; // Subtotal Awal (Pra-Acara) (Rp)
  discountType: 'Rp' | '%'; // Diskon Tipe
  discountValue: number; // Diskon Nilai
  discountAmount: number; // Diskon (Rp)
  totalAwal: number; // TOTAL AWAL (Rp)
  biayaTambahanPascaAcara: number; // Biaya Tambahan Pasca Acara (Rp)
  totalFinal: number; // TOTAL FINAL (Rp)
  
  // 6. PEMBAYARAN (DP / PELUNASAN 1 / PELUNASAN FINAL)
  dealStatus: DealStatus;
  dpAmount: number; // DP Diterima (Rp)
  dpDate: string; // Tanggal DP
  dpYear: number; // Tahun DP Masuk (bisa beda dengan eventYear untuk cross-year DP!)
  pelunasan1Amount: number; // Pelunasan 1 Diterima (Rp)
  pelunasan1Date: string; // Tanggal Pelunasan 1
  pelunasan1Year: number;
  sisaSebelumAcara: number; // Sisa Sebelum Acara (Rp) = TOTAL AWAL - DP - Pelunasan 1
  pelunasanFinalAmount: number; // Pelunasan Final Diterima (Rp)
  pelunasanFinalDate: string; // Tanggal Pelunasan Final
  pelunasanFinalYear?: number;
  totalTerbayar?: number; // Total Pembayaran yang Diterima
  sisaTagihanTotal: number; // Sisa Tagihan Total (Rp)
  paymentStatus: PaymentStatus;
  
  // 7. CHECKLIST SOP TANDA SAPA
  sopHMin14DataClient: SOPStatus; // H-14 Data Client Diserahkan
  sopHMin10BriefingDemo: SOPStatus; // H-10 Briefing & Demo
  sopHMin7ConfirmDeviceCrew: SOPStatus; // H-7 Konfirmasi Device/Crew
  sopHMin1BriefingAkhirCrew: SOPStatus; // H-1 Briefing Akhir Crew
  sopHariHEksekusi: SOPStatus; // Hari-H Eksekusi Selesai
  sopHPlus1LaporanTerkirim: SOPStatus; // H+1 s/d 3 Laporan Terkirim
  
  // 8. CREW & SCAN OPERATOR ASSIGNMENT (PIC Scan 1 - 10)
  picTandaSapa: string; // Lead PIC / SPV (e.g. Deki, Yoghi, Andi Pratama)
  picScans: string[]; // [PIC SCAN 1, PIC SCAN 2, ... PIC SCAN 10]
  picBackend?: string; // Backend/IT Support (e.g. Yoghi)
  picTeknisi?: string; // Teknisi Lapangan (opsional jika device > 1)
  
  // Status Pelunasan Payroll PIC & Crew per Event
  crewPayrollStatus?: 'Paid' | 'Unpaid'; // Status Pembayaran Honor Crew (Combined: Paid jika semua PIC lunas)
  crewPayrollPaidDate?: string; // Tanggal Pembayaran Honor Crew (YYYY-MM-DD)
  crewPayrollProof?: string; // Image base64 / URL / No Bukti Transfer
  crewPayrollPaidBy?: PaidByPerson; // 'Kas Kantor' | 'Deki' | 'Yoghi'
  crewPayrollNotes?: string; // Catatan Pelunasan Crew Fee
  crewPayments?: Record<string, IndividualCrewPayment>; // Detail pelunasan & bukti TF per PIC/Crew
  
  // 9. LAIN-LAIN
  syncStatus: 'Synced' | 'Pending' | 'Error';
  calendarId?: string; // Calendar event ID
  calendarSynced?: boolean;
  calendarSyncedAt?: string;
  calendarUrl?: string;
  briefingNotes?: string; // e.g. "Neyra Organizer (1st program)"
  notes?: string; // Catatan internal
  quickNotes?: string; // Quick Notes: ad-hoc client feedback & event details
  quickNotesTags?: string[]; // Tagar cepat e.g. ['#FeedbackKlien', '#Urgent']
  priceLocked?: boolean; // Status Price Lock jika DP sudah masuk
  
  // 10. PROJECT KEEPER & WORKFLOW PASCA-PRODUKSI
  keeperStaffId?: string;
  keeperStaffName?: string;
  keeperFee?: number;
  keeperFeeStatus?: 'Paid' | 'Unpaid';
  productionStage?: 'Pre-Event' | 'Event Day' | 'Post-Production' | 'Delivery' | 'Completed';
  workflowEditingFoto?: 'Pending' | 'In Progress' | 'Done';
  workflowEditingVideo?: 'Pending' | 'In Progress' | 'Done';
  workflowCetakAlbum?: 'Pending' | 'In Progress' | 'Done';
  workflowDelivery?: 'Pending' | 'Shipped' | 'Delivered';
  shippingCourier?: string;
  shippingTrackingNumber?: string;
  shippingDate?: string;
  outputChecklistFlashdisk?: boolean;
  outputChecklistPhotobook?: boolean;
  outputChecklistTeaser?: boolean;
  outputChecklistCinematic?: boolean;
  outputDriveLink?: string;
  
  // 11. KALKULASI & INDIKATOR KELAYAKAN
  overheadAllocation: number; // Alokasi Overhead (Rp)
  totalProductionCost: number; // Total Biaya Produksi (Rp) - Honor Crew, Device Rent, Operasional
  isManualHPP?: boolean; // Flag manual override total HPP
  hppSnapshot?: ProjectHppSnapshot; // Snapshot Rate & HPP Historis Terkunci (Beku permanen)
  netProfit: number; // Net Profit (Rp)
  profitMarginPct: number; // Margin Profit (%)
  roiPct: number; // ROI per Project (%)
  feasibilityStatus: FeasibilityStatus; // Status Kelayakan ('LAYAK' | 'RUGI' | 'MARGIN TIPIS')

  // Backwards-compat aliases for generic table & card views
  code?: string;
  title?: string;
  category?: string;
  lead?: string;
  status?: string;
  priority?: string;
  progress?: number;
  estimatedBudget?: number;
  actualCost?: number;
  manpower?: Array<{ staffId: string; staffName: string; role: string; fee: number; paidStatus: 'Unpaid' | 'Paid' }>;
  checklist?: Array<{ id: string; text: string; completed: boolean }>;
  updatedAt?: string;
}

// -------------------------------------------------------------
// TABLE 2: PAYROLL PIC PER EVENT
// -------------------------------------------------------------
export interface CrewEventAssignment {
  slot: number; // 1 - 10
  name: string;
  role: string;
  baseFee: number;
  otHours: number;
  otFee: number;
  totalFee: number;
  status: 'Paid' | 'Unpaid';
  paidDate?: string;
}

export interface IndividualCrewPayment {
  id: string; // e.g. "spv", "backend", "teknisi", "crew-0", "crew-1"
  roleName: string; // e.g. "Lead SPV", "Backend / IT", "Teknisi Lapangan", "PIC Scan #1"
  personName: string; // Nama kru
  amount: number;
  status: 'Paid' | 'Unpaid';
  paidDate?: string;
  paidBy?: PaidByPerson;
  proof?: string;
  notes?: string;
}

export interface PayrollEventRecord {
  id: string;
  projectId: string;
  eventNo: number;
  clientName: string;
  eventDate: string;
  month: string; // 'YYYY-MM'
  year: number;
  spv: {
    name: string;
    baseFee: number;
    otHours: number;
    otFee: number;
    totalFee: number;
    status: 'Paid' | 'Unpaid';
    paidDate?: string;
  };
  crewScans: CrewEventAssignment[];
  totalPayrollEvent: number;
  totalSudahDibayar: number;
  totalBelumDibayar: number;
}

// -------------------------------------------------------------
// HISTORICAL HPP RATE SNAPSHOT (Kunci Tarif Historis per Project)
// -------------------------------------------------------------
export interface ProjectHppSnapshot {
  isLocked: boolean;
  lockedAt?: string;             // Tanggal penguncian (ISO string / YYYY-MM-DD)
  lockedBy?: string;             // Nama PIC / User yang mengunci (misal: 'Deki', 'Finance')
  lockReason?: string;           // Alasan kunci (misal: 'Deal Kontrak', 'Event Selesai')
  snapshotRates: {
    spvBaseFee: number;
    spvOtRate: number;
    crewBaseFee: number;
    crewOtRate: number;
    teknisiFee: number;
    bahanHabisPakai: number;
    opsLapangan: number;
    depresiasiAlat: number;
    waGateway: number;
    costEkstraKuotaPerBlock: number;
    costManualCall: number;
    extraDeviceCostPerUnit: number;
  };
  breakdown: Array<{ label: string; amount: number }>;
  totalHpp: number;
  totalCrewPayroll: number;
}

// -------------------------------------------------------------
// TABLE 3: LOG PENGELUARAN OPS (Operational Expenses)
// -------------------------------------------------------------
export type ExpenseCategory = 
  | 'Transport & Bensin' 
  | 'Konsumsi Crew' 
  | 'Perlengkapan & ATK' 
  | 'Kuota & Internet' 
  | 'Sewa Peralatan / Extra Device' 
  | 'Maintenance & Hardware' 
  | 'Marketing & Iklan' 
  | 'Operasional Venue'
  | 'Software & Server Cloud'
  | 'Biaya Sewa & Listrik Studio'
  | 'Honor / Fee PIC'
  | 'Lain-lain';

export type PaidByPerson = 'Deki' | 'Yoghi' | 'Kas Kantor' | 'Tim Lapangan' | 'Petty Cash';

export interface LogPengeluaranOps {
  id: string;
  tanggal: string; // YYYY-MM-DD
  deskripsi: string;
  kategori: ExpenseCategory;
  nominal: number;
  dibayarOleh: PaidByPerson;
  status: 'Lunas' | 'Talangan - Belum Diganti';
  noBukti?: string;
  bulan: string; // Auto-generated YYYY-MM
  tahun: number;
  notes?: string;
  buktiTransfer?: string; // Image base64 / URL / No Ref Transfer
  
  // Transparansi & Linkage ke Project vs Overhead
  allocationType?: 'PROJECT' | 'OVERHEAD' | 'STOCK'; // event-specific · office overhead · consumable stock purchase (its cost reaches events via HPP)
  projectId?: string;
  projectName?: string;
  isAutoGenerated?: boolean;
  /** Recurring cost (Master Data → Biaya rutin) this entry was recorded from */
  sourceId?: string;
}

// -------------------------------------------------------------
// TABLE 4: MASTER PAKET
// -------------------------------------------------------------
export interface MasterPaket {
  id: string;
  namaPaket: string;
  serviceType: string;
  deskripsi: string;
  maxQuota: number;
  harga: number;
  durationHours?: number; // Durasi event (jam), e.g. 3 jam (Standard), 5 jam (Premium)
  // --- HPP Components ---
  hppBahan?: number;
  hppGajiSpv?: number;
  hppGajiCrew?: number;
  hppOps?: number;
  hppDepresiasi?: number;
  hppWaGateway?: number;
  hppBackend?: number; // Setup data tamu, QR & undangan (rate card backend)
  /** What one event of this package needs; HPP fields above are derived from it (see utils/paketCosting) */
  recipe?: PaketRecipe;
}

export interface PaketRecipe {
  spvCount: number;
  spvRateId: string; // Rate card id (master_data/crew_rates)
  operatorCount: number; // Base operators, excluding extra devices
  operatorRateId: string;
  baseShiftHours: number; // Hours covered by the base fee; package hours beyond this are paid as overtime
  includeBackend: boolean;
  usesHardware: boolean; // AIO PC + printer on site → depreciation applies
  stickersPerGuest: number;
  namecardsPerGuest: number;
  waMessagesPerGuest: number;
  transport: number; // Rp per event
  mealsPerCrew: number; // Meal portions per crew member
}

export interface CostingParams {
  targetEventsPerMonth: number; // Spreads depreciation & monthly fixed costs per event
  mealCostPerPortion: number;
  waCostPerMessage: number;
  stickerUnitCost: number; // Fallback when no thermal-sticker stock item exists
  namecardUnitCost: number; // Fallback when no name-card stock item exists
}

// -------------------------------------------------------------
// TABLE 5: MASTER ADD-ON & RSVP
// -------------------------------------------------------------
export interface MasterAddon {
  id: string;
  item: string;
  keterangan: string;
  basePrice: number;
  hppPrice?: number;
  satuan?: string;
}

// -------------------------------------------------------------
// TABLE 6: MASTER PIC & RATE CARD (CREW DATA)
// -------------------------------------------------------------
export interface MasterCrewRate {
  id: string;
  role: string;
  feePerEvent: number;
  feeOvertimePerJam: number;
  keterangan: string;
}

export interface MasterCrewDirectory {
  id: string;
  nama: string;
  role: string;
  noHp: string;
  bank: string;
  noRekening: string;
  statusAktif: boolean;
}

// -------------------------------------------------------------
// TABLE 7: PERALATAN (ASSETS & DEPRECIATION / CAPEX)
// -------------------------------------------------------------
export interface MasterPeralatan {
  id: string;
  no: number;
  namaAlat: string;
  qty: number;
  satuan: string;
  hargaSatuan: number;
  total: number;
  umurEkonomisBulan: number;
  penyusutanPerBulan: number;
  keterangan: string;
}

// -------------------------------------------------------------
// TABLE 8: BAHAN HABIS PAKAI & SUBS & BIAYA OPS BULANAN
// -------------------------------------------------------------
export interface MasterBahanDanSubs {
  id: string;
  item: string;
  tipe: 'Bahan Habis Pakai' | 'Biaya Langganan / Software' | 'Biaya Operasional Bulanan';
  kategori?: ExpenseCategory; // Direct mapping to Log Pengeluaran Ops category
  biayaPerBulan: number;
  biayaPerTahun: number;
  tanggalRenewal?: string; // e.g. "Awal Bulan (Tgl 1)", "Akhir Bulan (Tgl 28)", "Tgl 15 Bulanan"
  siklusPembayaran?: 'Bulanan' | 'Tahunan' | 'Per Event';
  autoSyncToLogOps?: boolean; // Toggles auto-sync to Log Pengeluaran Ops Overhead
  keterangan: string;
}

// -------------------------------------------------------------
// TABLE 8B: INVENTARIS STOK BAHAN HABIS PAKAI (CONSUMABLES)
// -------------------------------------------------------------
export interface ConsumableStockItem {
  id: string;
  namaItem: string;
  kategori: 'Thermal Sticker' | 'Kartu Nama' | 'Gelang/Wristband' | 'Lainnya';
  kemasan: 'Roll' | 'Box' | 'Pack' | 'Pcs';
  isiPerKemasan: number; // e.g. 450 sticker/roll, 100 lembar/box
  satuanIsi: 'stiker' | 'lembar' | 'pcs' | 'gelang';
  hargaBeliPerKemasan: number;
  stokAwalKemasan: number; // Total kemasan yang dibeli/dimiliki
  minStokKemasan: number; // Peringatan restock jika di bawah angka ini
  keterangan: string;
}

export interface ConsumableUsageEvent {
  projectId: string;
  client: string;
  eventDate: string;
  guestCount: number;
  thermalStickersUsed: number;
  thermalRollsUsed: number;
  namecardsUsed: number;
  namecardBoxesUsed: number;
  estimatedCost: number;
}

// -------------------------------------------------------------
// TABLE 9: REPORT KEUANGAN BULANAN (Aggregated)
// -------------------------------------------------------------
export interface ReportKeuanganBulanan {
  bulan: string;
  bulanLabel: string;
  projectBaruDeal: number;
  projectEventTerlaksana: number;
  totalNilaiKontrakAkrual: number; // Akrual
  totalKasMasukCashBasis: number; // Cash basis
  hppProyek: number; // HPP Produksi (Kru, Bahan, Ops Lapangan, Depresiasi)
  payrollPICAkrual: number; // Porsi honor kru
  opsExpenses: number; // Biaya Ops Kantor
  totalPengeluaran: number; // HPP event (accrual) + office overhead
  kasKeluar: number; // All paid expenses (cash basis)
  labaAkrual: number;
  netCashFlow: number;
  marginLabaBersihPct: number;
  rataLabaPerProject: number;
  saldoUtangPIC: number;
  saldoTalanganOwner: number;
}

// -------------------------------------------------------------
// TABLE 10: ALOKASI KAS MASUK (OMZET) & NET PROFIT SHARING (12-Month Matrix)
// -------------------------------------------------------------
export interface AlokasiKasCategory {
  kategori: string;
  persentase: number;
  monthly: number[]; // Index 0-11 for Jan-Dec
  total: number;
  subCategories?: {
    label: string;
    persentase: number;
    monthly: number[];
    total: number;
  }[];
}

export interface NetProfitShareRow {
  partner: string;
  sharePct: number;
  monthly: number[]; // Index 0-11 for Jan-Dec
  total: number;
  roleDescription?: string;
}

export interface MonthlyOmzetDistribution {
  bulan: string;
  bulanLabel: string;
  pendapatanAkrual: number;
  kasMasukAktual: number;
  targetOperasional50: number;
  targetGajiFounder30: number;
  targetLabaDitahan20: number;
  hppAktual: number;
  biayaOperasionalAktual: number;
  totalPengeluaranAktual: number;
  kasKeluarAktual: number; // All paid expenses (cash basis)
  netCashFlow: number;
  labaAkrual: number;
  escrowSecured: number;
  escrowReleased: number;
  labaDitahanAktual: number;
  gajiFounderAktual: number;
  availableCash: number;
  gajiFounder1Deki: number;
  gajiFounder2Yoghi: number;
  profitShareDeki70: number;
  profitShareYoghi30: number;
  
  // Legacy aliases to prevent TS errors in other views
  pendapatan?: number;
  hpp?: number;
  labaKotor?: number;
  biayaOperasionalTetap?: number;
  alokasiDanaRevenueOps?: number;
  labaUsahaEbitda?: number;
  labaBersih?: number;
  operasionalUsaha?: number;
  cadanganLabaDitahan?: number;
  totalBudgetGajiFounder?: number;
}

// -------------------------------------------------------------
// TABLE 11: DASHBOARD KELAYAKAN & BEP & RC RATIO
// -------------------------------------------------------------
export interface DashboardKelayakanMetrics {
  totalInvestasiAwal: number;
  totalRevenueAkrual: number;
  totalRevenueCashBasis: number;
  totalBiayaProduksiDanOps: number;
  totalLabaBersih: number;
  bepEventPerTahun: number;
  paybackPeriodBulan: number;
  rcRatioOperasional: number;
  isLayak: boolean;
  saldoUtangPIC: number;
  saldoTalanganOwner: number;
}

// Staff Member & Payroll Legacy Definitions
export interface StaffMember {
  id: string;
  name: string;
  role: string;
  category: 'Owner' | 'Core Team' | 'Crew Scan PC AIO' | 'Crew Scan Device' | 'Crew Scan iPad' | 'Freelance SPV' | string;
  phone: string;
  email: string;
  defaultFee: number;
  active: boolean;
}

export interface PayrollRecord {
  id: string;
  personName: string; // 'Deki (Owner)' | 'Yoghi (Owner)' | Staff Name
  role: 'Owner' | 'Core Team' | 'Crew Scan PC AIO' | 'Crew Scan Device' | 'Crew Scan iPad' | 'Freelance SPV' | string;
  month: number; // 1 - 12
  year: number; // 2026 | 2027 | 2028
  baseSalary: number; // Gaji Pokok / Prive Rutin
  profitShare: number; // Bagi Hasil Projek / Bonus
  allowance: number; // Tunjangan Operasional
  deductions: number; // Potongan Kasbon
  totalPayout: number; // Net payout
  status: 'Paid' | 'Pending' | 'Draft';
  paymentDate?: string;
  paymentMethod: string; // 'Transfer BCA' | 'Transfer Mandiri' | 'Cash'
  notes?: string;
  buktiTransfer?: string; // Image base64 / URL / No Ref Transfer
}

export interface EscrowAlert {
  projectId: string;
  projectName: string;
  clientName: string;
  eventDate: string;
  amount: number;
  type: 'AMANKAN' | 'RELEASE';
  fromAccount: AccountType;
  toAccount: AccountType;
}

export type AccountType = 'ESCROW' | 'OPERASIONAL' | 'LABA' | 'PETTY CASH';

export interface MutationRecord {
  id: string;
  tanggal: string;
  dariRekening: AccountType | 'KLIEN' | 'KRU' | 'TIM LAPANGAN' | 'VENDOR' | 'PENGELUARAN OPS' | 'TIM INTERNAL';
  keRekening: AccountType | 'KLIEN' | 'KRU' | 'TIM LAPANGAN' | 'VENDOR' | 'PENGELUARAN OPS' | 'TIM INTERNAL';
  nominal: number;
  keterangan: string;
  kategori: string;
  isAuto?: boolean;
  projectId?: string;
  status?: 'Pending' | 'Secured' | 'Released' | 'Completed';
  transactionId?: string;
}

export interface CashflowTransaction {
  id: string;
  date: string;
  year: number;
  month: number;
  type: 'IN' | 'OUT';
  category: 
    | 'DP Guestbook (Uang Muka)'
    | 'Pelunasan 1 (Pra-Acara)'
    | 'Pelunasan Final (Pasca Acara)'
    | 'Penggajian Deki (Owner)'
    | 'Penggajian Yoghi (Owner)'
    | 'Honor Kru Scan & SPV'
    | 'Sewa Extra Device (PC AIO + Printer)'
    | 'Sewa Extra Device'
    | 'Sewa Extra Device & iPad'
    | 'Operasional Venue & Transport'
    | 'Prive / Kasbon'
    | 'Lain-lain';
  amount: number;
  relatedProjectId?: string;
  relatedProjectCode?: string;
  description: string;
  account: string;
}

export interface FilterState {
  search: string;
  serviceType: string;
  dealStatus: string;
  paymentStatus: string;
  feasibilityStatus: string;
  picLead: string;
  yearFilter: string; // 'all' | '2026' | '2027' | '2028' | dynamic year string
  weddingOrganizer?: string; // Filter by WO
  clientSource?: string; // Filter by Source of Client
}

export interface InvoiceSettings {
  companyName: string;
  tagline?: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  instagram?: string;
  logoUrl?: string;
  bankName: string;
  bankAccount: string;
  bankAccountName: string;
  secondaryBankName?: string;
  secondaryBankAccount?: string;
  secondaryBankAccountName?: string;
  signatureTitle?: string;
  signatureName?: string;
  signatureRole?: string;
  invoiceNotes?: string;
  termsAndConditions: string;

  // E-Signature (Tanda Tangan Digital)
  eSignEnabled?: boolean;
  eSignType?: 'draw' | 'upload' | 'preset';
  eSignUrl?: string;
  eSignTypedText?: string;
  eSignFontFamily?: string;
  eSignColor?: string;
  eSignOffsetX?: number;
  eSignOffsetY?: number;
  eSignScale?: number;

  // E-Stamp (Cap Stempel Digital Resmi)
  eStampEnabled?: boolean;
  eStampType?: 'preset' | 'upload';
  eStampUrl?: string;
  eStampTextTop?: string;
  eStampTextCenter?: string;
  eStampTextBottom?: string;
  eStampColor?: string;
  eStampOpacity?: number;
  eStampOffsetX?: number;
  eStampOffsetY?: number;
  eStampRotation?: number;
  eStampSize?: number;
}

export interface CalendarSettings {
  connected: boolean;
  accountEmail: string;
  calendarId: string;
  embedUrl?: string;
  embedCode?: string;
  autoCreateEvent: boolean;
  includeInvoiceDesc: boolean;
  includeCrew: boolean;
  includeContact: boolean;
  eventPrefix: string;
  defaultDurationHours: number;
  enableAlarms: boolean;
  lastSyncedAt?: string;
  /** Apps Script (apps-script/kalender) keeps the team calendar in sync; the app stops opening prefilled links */
  autoSync?: boolean;
}

/** Written by the Apps Script to sync/calendar.status */
export interface CalendarSyncStatus {
  state?: 'ok' | 'error' | 'paused';
  message?: string;
  lastRunAt?: string;
  lastCheckAt?: string;
  total?: number;
  counts?: { created: number; updated: number; deleted: number; unchanged: number };
  events?: Record<string, { eventId: string; link: string; syncedAt: string }>;
}
