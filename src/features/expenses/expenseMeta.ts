import { ExpenseCategory, PaidByPerson } from '../../types';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Transport & Bensin',
  'Konsumsi Crew',
  'Honor / Fee PIC',
  'Perlengkapan & ATK',
  'Kuota & Internet',
  'Sewa Peralatan / Extra Device',
  'Maintenance & Hardware',
  'Operasional Venue',
  'Marketing & Iklan',
  'Software & Server Cloud',
  'Biaya Sewa & Listrik Studio',
  'Lain-lain'
];

export const PAID_BY: PaidByPerson[] = ['Kas Kantor', 'Petty Cash', 'Deki', 'Yoghi', 'Tim Lapangan'];

/** Paid from someone's own pocket → stays a reimbursement liability until marked as replaced */
export const isPersonalPayer = (p: PaidByPerson) => p === 'Deki' || p === 'Yoghi' || p === 'Tim Lapangan';

const KEYWORDS: [ExpenseCategory, string[]][] = [
  ['Honor / Fee PIC', ['honor', 'fee', 'gaji', 'upah', 'payroll', 'bonus', 'thr', 'kru', 'crew fee']],
  ['Transport & Bensin', ['bensin', 'tol', 'parkir', 'transport', 'bbm', 'grab', 'gojek', 'taksi', 'ojek', 'tiket', 'travel', 'pertalite', 'pertamax']],
  ['Konsumsi Crew', ['makan', 'minum', 'konsumsi', 'snack', 'kopi', 'nasi', 'catering', 'katering', 'aqua']],
  ['Perlengkapan & ATK', ['lakban', 'kabel ties', 'cutter', 'kertas', 'thermal', 'stiker', 'sticker', 'atk', 'baterai', 'battery', 'amplop', 'plastik', 'kartu nama']],
  ['Kuota & Internet', ['kuota', 'internet', 'mifi', 'modem', 'wifi', 'pulsa', 'paket data']],
  ['Sewa Peralatan / Extra Device', ['sewa alat', 'rental', 'ht', 'tablet', 'laptop', 'monitor', 'tv', 'scanner']],
  ['Maintenance & Hardware', ['servis', 'service', 'perbaikan', 'sparepart', 'adapter', 'charger', 'powerbank', 'ssd', 'ram', 'hardware']],
  ['Marketing & Iklan', ['iklan', 'ads', 'meta', 'instagram', 'tiktok', 'promosi', 'banner', 'brosur', 'endorse']],
  ['Operasional Venue', ['venue', 'gedung', 'ballroom', 'retribusi', 'security', 'satpam', 'tips']],
  ['Software & Server Cloud', ['hosting', 'domain', 'cloud', 'server', 'vps', 'wa gateway', 'senderblast', 'langganan', 'software', 'subscription']],
  ['Biaya Sewa & Listrik Studio', ['sewa kantor', 'sewa studio', 'virtual office', 'listrik', 'pln']]
];

/** Best-guess category from the description (user can still change it) */
export function suggestCategory(description: string): ExpenseCategory | null {
  const text = description.toLowerCase();
  for (const [category, words] of KEYWORDS) {
    if (words.some(w => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(text))) return category;
  }
  return null;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}
