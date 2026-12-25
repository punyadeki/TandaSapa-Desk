import type { BadgeTone } from '../components/ui/Card';
import { DealStatus, PaymentStatus, Project, SOPStatus } from '../types';

/** Human labels + badge tones for statuses stored with their legacy values in Firestore */

export const DEAL_OPTIONS: { value: DealStatus; label: string }[] = [
  { value: 'Follow Up', label: 'Follow up' },
  { value: 'Pitching', label: 'Pitching' },
  { value: 'Draft', label: 'Draft penawaran' },
  { value: 'Deal (Kontrak+DP)', label: 'Deal' },
  { value: 'Deal (Lunas)', label: 'Deal · lunas' },
  { value: 'Completed', label: 'Selesai' },
  { value: 'Lost', label: 'Batal' }
];

export const PROSPECT_DEALS: DealStatus[] = ['Follow Up', 'Pitching', 'Draft'];
export const isProspect = (p: Pick<Project, 'dealStatus'>) => PROSPECT_DEALS.includes(p.dealStatus);
export const isCancelled = (p: Pick<Project, 'dealStatus'>) => ['Lost', 'Batal', 'Cancelled'].includes(p.dealStatus as string);

export function dealLabel(status: string): string {
  return DEAL_OPTIONS.find(o => o.value === status)?.label ?? status;
}

export function dealTone(status: string): BadgeTone {
  if (status === 'Completed') return 'dark';
  if (status === 'Deal (Kontrak+DP)' || status === 'Deal (Lunas)') return 'positive';
  if (status === 'Lost') return 'negative';
  if (PROSPECT_DEALS.includes(status as DealStatus)) return 'warning';
  return 'neutral';
}

export function paymentLabel(status: string): string {
  switch (status) {
    case 'LUNAS FINAL':
      return 'Lunas final';
    case 'LUNAS (PRA-ACARA)':
      return 'Lunas';
    case 'DP Paid':
      return 'DP masuk';
    case 'Sisa Tagihan Pasca Acara':
      return 'Tagihan pasca acara';
    case 'Belum Lunas':
      return 'Belum bayar';
    default:
      return status || 'Belum bayar';
  }
}

export function paymentTone(status: string): BadgeTone {
  if (status === 'LUNAS FINAL' || status === 'LUNAS (PRA-ACARA)') return 'positive';
  if (status === 'DP Paid') return 'neutral';
  if (status === 'Sisa Tagihan Pasca Acara') return 'warning';
  return 'outline';
}

export const SOP_STEPS: { key: keyof Project; short: string; label: string }[] = [
  { key: 'sopHMin14DataClient', short: 'H-14', label: 'Data tamu dari klien' },
  { key: 'sopHMin10BriefingDemo', short: 'H-10', label: 'Briefing & demo ke WO' },
  { key: 'sopHMin7ConfirmDeviceCrew', short: 'H-7', label: 'Konfirmasi device & kru' },
  { key: 'sopHMin1BriefingAkhirCrew', short: 'H-1', label: 'Briefing akhir kru' },
  { key: 'sopHariHEksekusi', short: 'Hari-H', label: 'Eksekusi acara' },
  { key: 'sopHPlus1LaporanTerkirim', short: 'H+1', label: 'Laporan terkirim' }
];

export const SOP_STATUS_ORDER: SOPStatus[] = ['Pending', 'On Progress', 'Done'];
export const sopLabel = (s: SOPStatus | string) => (s === 'Done' ? 'Selesai' : s === 'On Progress' ? 'Proses' : 'Belum');
export const nextSopStatus = (s: SOPStatus | string): SOPStatus => (s === 'Done' ? 'Pending' : s === 'On Progress' ? 'Done' : 'On Progress');

export function sopDoneCount(p: Partial<Project>): number {
  return SOP_STEPS.filter(s => p[s.key] === 'Done').length;
}

/** Local-time date from "YYYY-MM-DD" (avoids the UTC shift of `new Date(string)`) */
export function parseDate(value?: string): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayLocal(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

export function daysFromToday(value?: string): number | null {
  const d = parseDate(value);
  if (!d) return null;
  return Math.round((d.getTime() - todayLocal().getTime()) / 86_400_000);
}

export function relativeDay(days: number | null): string {
  if (days === null) return '—';
  if (days === 0) return 'Hari ini';
  if (days === 1) return 'Besok';
  if (days === -1) return 'Kemarin';
  if (days < 0) return `${Math.abs(days)} hari lalu`;
  return `${days} hari lagi`;
}

/** "29 Sep 2026" */
export function formatDateShort(value?: string): string {
  const d = parseDate(value);
  return d ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
}

/** "Selasa, 29 September 2026" */
export function formatDateLong(value?: string): string {
  const d = parseDate(value);
  return d ? d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '—';
}

/** "2026-10-24" in the device's own timezone — toISOString() would give the UTC date, a day behind before 07:00 WIB */
export const toIsoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const isoToday = () => toIsoDate(todayLocal());

export type { PaymentStatus };
