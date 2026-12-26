import { InvoiceSettings, MasterAddon, MasterPaket, Project } from '../../types';
import { formatCurrencyIDR } from '../../utils/formatters';
import { formatDateLong, formatDateShort, isoToday, parseDate, toIsoDate } from '../../utils/status';

export type InvoiceKind = 'lengkap' | 'dp' | 'pelunasan' | 'hari-h';

export const INVOICE_KINDS: { value: InvoiceKind; label: string; title: string }[] = [
  { value: 'lengkap', label: 'Lengkap', title: 'Invoice' },
  { value: 'dp', label: 'Uang muka', title: 'Invoice uang muka' },
  { value: 'pelunasan', label: 'Pelunasan', title: 'Invoice pelunasan' },
  { value: 'hari-h', label: 'Hari-H', title: 'Invoice tagihan hari-H' }
];

export interface InvoiceLine {
  description: string;
  detail?: string;
  qty: string;
  unitPrice?: number;
  amount: number;
}

export interface InvoiceModel {
  number: string;
  kind: InvoiceKind;
  title: string;
  issueDate: string;
  dueDate: string;
  lines: InvoiceLine[];
  postEventLines: InvoiceLine[];
  subtotal: number;
  discount: number;
  totalBeforeEvent: number;
  postEventTotal: number;
  total: number;
  payments: { label: string; date?: string; amount: number }[];
  paid: number;
  balance: number;
  /** What this specific document asks the client to pay */
  amountDue: number;
  amountDueLabel: string;
  status: 'lunas' | 'dp' | 'tagihan';
}

/** Suggested down payment when none is recorded yet (terms: DP 20%) */
export const DP_RATIO = 0.2;

export function invoiceNumber(project: Project, issueDate: string, prefix = 'INV/TANDASAPA'): string {
  const [y, m] = (issueDate || isoToday()).split('-');
  return `${prefix}/${y}${m}/${String(project.no || 0).padStart(3, '0')}`;
}

/** Strip internal costing notes from master add-on descriptions before showing them to clients */
const clientFacing = (text?: string) => {
  if (!text) return undefined;
  const first = text.split(/\.\s/)[0];
  return /HPP|margin|isi manual|Upah|biaya aktual/i.test(first) ? undefined : first.replace(/\.$/, '');
};

/** Pelunasan paling lambat H-3 sebelum acara, sesuai ketentuan */
export const SETTLEMENT_DAYS = 3;

/** Jatuh tempo otomatis: DP saat invoice terbit, tagihan hari-H di tanggal acara, sisanya H-3 */
export function defaultDueDate(kind: InvoiceKind, eventDate: string | undefined, issueDate: string): string {
  const event = kind === 'dp' ? null : parseDate(eventDate);
  if (!event) return issueDate;
  if (kind !== 'hari-h') event.setDate(event.getDate() - SETTLEMENT_DAYS);
  const due = toIsoDate(event);
  return due < issueDate ? issueDate : due;
}

export function buildInvoice(
  project: Project,
  options: { kind: InvoiceKind; issueDate?: string; dueDate?: string; paketList: MasterPaket[]; addonList: MasterAddon[] }
): InvoiceModel {
  const { kind, paketList, addonList } = options;
  const addon = (id: string) => addonList.find(a => a.id === id);
  const paket = paketList.find(p => p.namaPaket === project.packageName);

  const lines: InvoiceLine[] = [];
  const isRsvpOnly = project.serviceType === 'RSVP Saja';
  lines.push({
    description: isRsvpOnly ? `RSVP mandiri via ${project.rsvpType === 'Website' ? 'website' : 'WhatsApp'}` : `Digital guestbook — paket ${project.packageName}`,
    detail: isRsvpOnly
      ? `${project.baseQuota || project.guestCount} tamu · 3× broadcast, follow-up call & live report, aktif 30 hari`
      : paket?.deskripsi || `Kuota ${project.baseQuota || 0} tamu`,
    qty: '1 paket',
    unitPrice: project.basePrice || 0,
    amount: project.basePrice || 0
  });
  if ((project.addonQuotaBlocks || 0) > 0) {
    const blocks = project.addonQuotaBlocks || 0;
    const rsvpWholeList = project.packageName !== 'Premium' && Boolean(project.upgradeRsvpManagement) && blocks * 50 >= (project.guestCount || 0);
    lines.push({
      description: rsvpWholeList ? 'Kuota RSVP seluruh tamu' : `Tambahan kuota tamu (${blocks * 50} tamu)`,
      detail: `Total ${project.guestCount || 0} tamu`,
      qty: `${blocks} × 50 tamu`,
      unitPrice: Math.round((project.addonQuotaPrice || 0) / blocks),
      amount: project.addonQuotaPrice || 0
    });
  }
  if ((project.upgradeRsvpPrice || 0) > 0) {
    lines.push({ description: addon('a3')?.item || 'Upgrade RSVP management', detail: 'RSVP interaktif, konfirmasi & reminder WhatsApp', qty: '1 event', unitPrice: project.upgradeRsvpPrice, amount: project.upgradeRsvpPrice || 0 });
  }
  if ((project.extraDeviceQty || 0) > 0) {
    const qty = project.extraDeviceQty || 0;
    lines.push({
      description: 'Extra device set',
      detail: clientFacing(addon('a4')?.keterangan) || 'PC all-in-one + printer thermal + 1 operator',
      qty: `${qty} set`,
      unitPrice: Math.round((project.extraDevicePrice || 0) / qty),
      amount: project.extraDevicePrice || 0
    });
  }
  if ((project.manualCallPraAcaraPrice || 0) > 0) {
    lines.push({
      description: 'Manual call service',
      detail: 'Konfirmasi kehadiran tamu via telepon',
      qty: project.manualCallPraAcaraQty ? `${project.manualCallPraAcaraQty} tamu` : '1',
      unitPrice: project.manualCallPraAcaraQty ? Math.round((project.manualCallPraAcaraPrice || 0) / project.manualCallPraAcaraQty) : undefined,
      amount: project.manualCallPraAcaraPrice || 0
    });
  }
  if ((project.transportAccommodationPrice || 0) > 0) {
    lines.push({ description: 'Transport & akomodasi luar kota', detail: project.venue || undefined, qty: '1 trip', amount: project.transportAccommodationPrice || 0 });
  }
  if ((project.addonItem1Price || 0) > 0) lines.push({ description: project.addonItem1Desc || 'Item tambahan', qty: '1', amount: project.addonItem1Price || 0 });
  if ((project.addonItem2Price || 0) > 0) lines.push({ description: project.addonItem2Desc || 'Item tambahan', qty: '1', amount: project.addonItem2Price || 0 });

  const postEventLines: InvoiceLine[] = [];
  if ((project.overtimeSpvPrice || 0) > 0) postEventLines.push({ description: 'Lembur SPV', qty: `${project.overtimeSpvHours || 0} jam`, amount: project.overtimeSpvPrice || 0 });
  if ((project.overtimeOperatorPrice || 0) > 0)
    postEventLines.push({ description: 'Lembur operator', qty: `${project.overtimeOperatorHours || 0} jam × device`, amount: project.overtimeOperatorPrice || 0 });
  if ((project.manualCallPascaAcaraPrice || 0) > 0)
    postEventLines.push({ description: 'Manual call tambahan', qty: project.manualCallPascaAcaraQty ? `${project.manualCallPascaAcaraQty} tamu` : '1', amount: project.manualCallPascaAcaraPrice || 0 });
  if ((project.addonItem3Price || 0) > 0) postEventLines.push({ description: project.addonItem3Desc || 'Item tambahan di lokasi', qty: '1', amount: project.addonItem3Price || 0 });

  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const discount = project.discountAmount || 0;
  const totalBeforeEvent = Math.max(0, subtotal - discount);
  const postEventTotal = postEventLines.reduce((s, l) => s + l.amount, 0);
  const total = totalBeforeEvent + postEventTotal;

  const payments = [
    { label: 'Uang muka (DP)', date: project.dpDate, amount: project.dpAmount || 0 },
    { label: 'Pelunasan', date: project.pelunasan1Date, amount: project.pelunasan1Amount || 0 },
    { label: 'Pelunasan akhir', date: project.pelunasanFinalDate, amount: project.pelunasanFinalAmount || 0 }
  ].filter(p => p.amount > 0);
  const paid = payments.reduce((s, p) => s + p.amount, 0);
  const balance = Math.max(0, total - paid);

  let amountDue = balance;
  let amountDueLabel = 'Sisa tagihan';
  if (kind === 'dp') {
    amountDue = (project.dpAmount || 0) > 0 ? project.dpAmount || 0 : Math.round((totalBeforeEvent * DP_RATIO) / 1000) * 1000;
    amountDueLabel = (project.dpAmount || 0) > 0 ? 'Uang muka' : `Uang muka (${DP_RATIO * 100}%)`;
  } else if (kind === 'hari-h') {
    amountDue = Math.min(postEventTotal, balance) || postEventTotal;
    amountDueLabel = 'Tagihan hari-H';
  } else if (kind === 'pelunasan') {
    amountDueLabel = 'Jumlah pelunasan';
  }

  const status: InvoiceModel['status'] = paid > 0 && balance === 0 ? 'lunas' : (project.dpAmount || 0) > 0 ? 'dp' : 'tagihan';

  const issueDate = options.issueDate || isoToday();
  return {
    number: invoiceNumber(project, issueDate),
    kind,
    title: INVOICE_KINDS.find(k => k.value === kind)!.title,
    issueDate,
    dueDate: options.dueDate || project.eventDate || issueDate,
    lines,
    postEventLines,
    subtotal,
    discount,
    totalBeforeEvent,
    postEventTotal,
    total,
    payments,
    paid,
    balance,
    amountDue,
    amountDueLabel,
    status
  };
}

/** Plain-text version for WhatsApp */
export function invoiceWhatsAppText(project: Project, inv: InvoiceModel, settings: InvoiceSettings, note?: string): string {
  const rp = formatCurrencyIDR;
  const out: string[] = [];
  out.push(`*${inv.title.toUpperCase()} — ${(settings.companyName || 'Tanda Sapa').toUpperCase()}*`);
  out.push(`No. ${inv.number}`);
  out.push('');
  out.push(`Klien: ${project.client}`);
  if (project.eventDate) out.push(`Acara: ${formatDateLong(project.eventDate)}${project.startTime ? `, ${project.startTime} WIB` : ''}`);
  if (project.venue) out.push(`Venue: ${project.venue}`);
  out.push('');
  const shown = inv.kind === 'hari-h' ? inv.postEventLines : inv.lines;
  shown.forEach(l => out.push(`• ${l.description}${l.qty && l.qty !== '1' && l.qty !== '1 paket' ? ` (${l.qty})` : ''}: ${rp(l.amount)}`));
  if (inv.kind !== 'hari-h') {
    if (inv.discount > 0) out.push(`• Diskon: −${rp(inv.discount)}`);
    if (inv.postEventTotal > 0) out.push(`• Tagihan hari-H: ${rp(inv.postEventTotal)}`);
    out.push(`Total: ${rp(inv.total)}`);
    if (inv.paid > 0) out.push(`Sudah dibayar: ${rp(inv.paid)}`);
  }
  out.push('');
  out.push(`*${inv.amountDueLabel}: ${rp(inv.amountDue)}*`);
  out.push(`Jatuh tempo: ${formatDateShort(inv.dueDate)}`);
  out.push('');
  const banks = [
    [settings.bankName, settings.bankAccount, settings.bankAccountName],
    [settings.secondaryBankName, settings.secondaryBankAccount, settings.secondaryBankAccountName]
  ].filter(([n, a]) => n && a);
  if (banks.length) {
    out.push('Transfer ke:');
    banks.forEach(([n, a, h]) => out.push(`• ${n} ${a}${h ? ` a.n. ${h}` : ''}`));
    out.push('');
  }
  if (note) {
    out.push(note);
    out.push('');
  }
  out.push('Mohon kirim bukti transfer ke nomor ini. Terima kasih 🙏');
  return out.join('\n');
}
