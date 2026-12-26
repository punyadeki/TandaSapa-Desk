import { ConsumableStockItem, MasterPeralatan, MasterBahanDanSubs, MasterPaket, MasterAddon, MasterCrewRate, MasterCrewDirectory, PayrollRecord, InvoiceSettings } from '../types';


export const CLIENT_SOURCES = [
  'Rekomendasi WO',
  'Instagram',
  'TikTok',
  'Bridestory',
  'Direct Client / Teman / Keluarga',
  'Vendor Rekanan',
  'Website / Google',
  'Repeat Order',
  'Lainnya'
];

export const POPULAR_WEDDING_ORGANIZERS = ['Tanpa WO (Direct Client)'];

export const INITIAL_INVOICE_SETTINGS: InvoiceSettings = {
  companyName: 'TANDA SAPA',
  tagline: 'Digital Guestbook Solution · The Art of Arriving',
  companyAddress: '',
  companyPhone: '',
  companyEmail: '',
  instagram: '@tandasapa.id',
  logoUrl: '/tanda-sapa-mark.png',
  // Bank details are intentionally blank: fill them in Pengaturan → Invoice before sending invoices
  bankName: '',
  bankAccount: '',
  bankAccountName: '',
  secondaryBankName: '',
  secondaryBankAccount: '',
  secondaryBankAccountName: '',
  signatureName: 'TandaSapa',
  signatureRole: 'Finance & Operation',
  invoiceNotes: 'Terima kasih telah mempercayakan buku tamu digital acara Anda kepada Tanda Sapa.',
  termsAndConditions: ''
};

/** Founder; nama lain diambil dari daftar kru dan project */
export const TEAM_LEADS = ['Deki', 'Yoghi'];


export const INITIAL_PAYROLLS: PayrollRecord[] = [];
export const INITIAL_CONSUMABLE_STOCKS: ConsumableStockItem[] = [];

/*
 * Semua isi master data (paket, harga, tarif & rekening kru, biaya, alat) hanya ada di Firestore. Repo ini publik:
 * jangan pernah menaruh data asli di sini. Daftar kosong tidak pernah dikirim ke Firestore.
 */
export const MASTER_PERALATAN_DATA: MasterPeralatan[] = [];
export const MASTER_BAHAN_DAN_SUBS_DATA: MasterBahanDanSubs[] = [];

export const MASTER_PAKET_DATA: MasterPaket[] = [];

export const MASTER_ADDON_DATA: MasterAddon[] = [];

export const MASTER_CREW_RATES: MasterCrewRate[] = [];

export const MASTER_CREW_DIRECTORY: MasterCrewDirectory[] = [];
