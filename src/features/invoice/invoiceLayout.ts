import { InvoiceSettings, Project } from '../../types';
import { formatCurrencyIDR } from '../../utils/formatters';
import { formatDateLong, formatDateShort } from '../../utils/status';
import { InvoiceLine, InvoiceModel } from './invoiceModel';
import { clean, FontKey, textWidth } from './invoiceFonts';

/**
 * Tata letak invoice A4 dalam satuan pt. Hasilnya daftar gambar sederhana yang dipakai dua tempat:
 * pratinjau (InvoiceDocument, SVG) dan file PDF (invoicePdf). Jadi yang tampil = yang tersimpan.
 */
export const PAGE = { width: 595.28, height: 841.89 };
const LEFT = 56;
const RIGHT = PAGE.width - 56;
const WIDTH = RIGHT - LEFT;
const TOP = 52;
/** Batas bawah isi; di bawahnya penutup & kontak */
const BOTTOM = PAGE.height - 92;

const INK = '#18181B';
const TEXT = '#3F3F46';
const MUTED = '#71717B';
const SUBTLE = '#9F9FA9';
const LINE = '#E4E4E7';

export type Op =
  | { type: 'text'; x: number; y: number; text: string; font: FontKey; size: number; color: string; tracking: number }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; color: string; width: number }
  | { type: 'pill'; x: number; y: number; w: number; h: number; color: string }
  | { type: 'image'; x: number; y: number; w: number; h: number; src: string }
  | { type: 'symbol'; x: number; y: number; h: number; color: string };

export interface Logo {
  src: string;
  width: number;
  height: number;
}

interface TextOptions {
  font?: FontKey;
  size?: number;
  color?: string;
  tracking?: number;
  align?: 'left' | 'right';
}

const rp = formatCurrencyIDR;
const STATUS = { lunas: 'Lunas', dp: 'DP diterima', tagihan: 'Menunggu pembayaran' } as const;
export const brandName = (name?: string) => (!name || /^tanda\s*sapa$/i.test(name.trim()) ? 'TandaSapa' : name.trim());

interface LayoutInput {
  project: Project;
  invoice: InvoiceModel;
  settings: InvoiceSettings;
  note?: string;
  logo: Logo | null;
}

/** Longgar bila muat satu halaman; kalau tidak, jaraknya dirapatkan dulu sebelum pindah halaman */
export function layoutInvoice(input: LayoutInput): Op[][] {
  const roomy = compose(input, false);
  return roomy.length === 1 ? roomy : compose(input, true);
}

function compose(input: LayoutInput, compact: boolean): Op[][] {
  /** Jarak longgar atau rapat */
  const gap = (roomy: number, tight: number) => (compact ? tight : roomy);
  const { project, invoice, settings, note, logo } = input;
  const pages: Op[][] = [[]];
  let y = TOP;
  const add = (op: Op) => pages[pages.length - 1].push(op);

  const text = (value: string, x: number, baseline: number, o: TextOptions = {}) => {
    const { font = 'body', size = 9, color = TEXT, tracking = 0, align = 'left' } = o;
    const t = clean(value, font);
    if (!t) return 0;
    const w = textWidth(t, font, size, tracking);
    add({ type: 'text', x: align === 'right' ? x - w : x, y: baseline, text: t, font, size, color, tracking });
    return w;
  };
  const label = (value: string, x: number, baseline: number, o: TextOptions = {}) => text(value.toUpperCase(), x, baseline, { font: 'label', size: 6.5, color: MUTED, tracking: 1.5, ...o });
  const rule = (at: number, color = LINE, x1 = LEFT, x2 = RIGHT) => add({ type: 'line', x1, x2, y1: at, y2: at, color, width: color === INK ? 0.75 : 0.6 });

  const wrap = (value: string, width: number, font: FontKey, size: number): string[] => {
    const out: string[] = [];
    for (const paragraph of String(value || '').split(/\r?\n/)) {
      let line = '';
      for (let word of clean(paragraph, font).split(/\s+/).filter(Boolean)) {
        // Kata yang lebih panjang dari kolom (mis. link) dipotong
        while (textWidth(word, font, size) > width) {
          let n = word.length - 1;
          while (n > 1 && textWidth(word.slice(0, n), font, size) > width) n--;
          if (line) out.push(line);
          line = '';
          out.push(word.slice(0, n));
          word = word.slice(n);
        }
        const next = line ? `${line} ${word}` : word;
        if (line && textWidth(next, font, size) > width) {
          out.push(line);
          line = word;
        } else line = next;
      }
      if (line) out.push(line);
    }
    return out;
  };
  /** Pindah halaman bila blok setinggi h tidak muat */
  const need = (h: number) => {
    if (y + h <= BOTTOM) return;
    pages.push([]);
    y = TOP;
    label(invoice.number, LEFT, y);
    text(project.client || '', RIGHT, y, { font: 'title', size: 10, color: INK, align: 'right' });
    rule(y + 12);
    y += 36;
  };

  // Kop: logo dan nomor
  if (logo) {
    const scale = Math.min(74 / logo.width, 44 / logo.height);
    add({ type: 'image', x: LEFT, y: TOP - 8, w: logo.width * scale, h: logo.height * scale, src: logo.src });
  } else text(brandName(settings.companyName), LEFT, TOP + 14, { font: 'display', size: 24, color: INK });
  label(invoice.title, RIGHT, TOP + 4, { align: 'right' });
  text(invoice.number, RIGHT, TOP + 19, { font: 'number', size: 9, color: INK, align: 'right', tracking: 0.2 });

  // Nama klien
  y = gap(162, 126);
  label('Ditagihkan kepada', LEFT, y);
  let size = gap(46, 38);
  const client = project.client || 'Klien';
  while (size > 22 && textWidth(clean(client, 'display'), 'display', size) > WIDTH) size -= 1;
  const nameLines = wrap(client, WIDTH, 'display', size);
  nameLines.forEach((line, i) => {
    y += i === 0 ? 14 + size * 0.72 : size * 1.02;
    // "&" dibuat italic abu, seperti "Arriving." di identitas TandaSapa
    let x = LEFT;
    line.split(/( & )/).forEach(part => {
      const amp = part === ' & ';
      const gap = size * 0.2;
      if (amp) x += gap;
      x += text(amp ? '&' : part, x, y, { font: amp ? 'displayItalic' : 'display', size, color: amp ? SUBTLE : INK });
      if (amp) x += gap;
    });
  });
  const contact = [project.clientContact, project.weddingOrganizer && `WO ${project.weddingOrganizer}`].filter(Boolean).join('   ·   ');
  if (contact) {
    y += 21;
    text(contact, LEFT, y, { size: 9, color: MUTED });
  }

  // Tanggal & acara
  y += gap(30, 20);
  rule(y);
  const columns: [string, string[], number, number][] = [
    ['Tanggal', [formatDateShort(invoice.issueDate)], LEFT, 84],
    ['Jatuh tempo', [formatDateShort(invoice.dueDate)], LEFT + 98, 84],
    ['Acara', [project.eventDate ? formatDateLong(project.eventDate) : 'Tanggal menyusul', project.startTime ? `${project.startTime} WIB` : ''], LEFT + 196, 142],
    ['Lokasi', [project.venue || 'Venue menyusul', project.guestCount ? `${project.guestCount} tamu` : ''], LEFT + 352, WIDTH - 352]
  ];
  let deepest = 0;
  columns.forEach(([title, values, x, w]) => {
    label(title, x, y + 20);
    let at = y + 35;
    values.filter(Boolean).forEach((v, i) =>
      wrap(v, w, i ? 'body' : 'number', 9).forEach(line => {
        text(line, x, at, { font: i ? 'body' : 'number', color: i ? MUTED : INK });
        at += 13;
      })
    );
    deepest = Math.max(deepest, at);
  });
  y = deepest + gap(24, 14);

  // Layanan
  const lineRow = (l: InvoiceLine) => {
    const title = wrap(l.description.replace(' — ', ' · '), 268, 'title', 12);
    const detail = wrap(l.detail || '', 268, 'body', 8.5);
    const h = gap(18, 14) + title.length * 15 + detail.length * 12.5 + gap(7, 4);
    need(h);
    let at = y + gap(21, 18);
    const first = at;
    title.forEach(t => {
      text(t, LEFT, at, { font: 'title', size: 12, color: INK });
      at += 15;
    });
    detail.forEach(t => {
      text(t, LEFT, at, { size: 8.5 });
      at += 12.5;
    });
    if (l.qty && l.qty !== '1 paket' && l.qty !== '1') {
      text(l.qty, RIGHT - 104, first, { color: TEXT, align: 'right' });
      if (l.unitPrice !== undefined) text(`@ ${rp(l.unitPrice)}`, RIGHT - 104, first + 13, { size: 8, color: MUTED, align: 'right' });
    }
    text(rp(l.amount), RIGHT, first, { font: 'number', size: 10, color: INK, align: 'right' });
    y += h;
    rule(y);
  };
  const lines = invoice.kind === 'hari-h' ? invoice.postEventLines : invoice.lines;
  label('Layanan', LEFT, y);
  y += 10;
  rule(y, INK);
  lines.forEach(lineRow);
  if (invoice.kind !== 'hari-h' && invoice.postEventLines.length > 0) {
    need(80);
    y += 26;
    label('Tagihan hari-H', LEFT, y);
    y += 10;
    rule(y, INK);
    invoice.postEventLines.forEach(lineRow);
  }

  // Ringkasan
  const rows: { name: string; value: string; strong?: boolean }[] = [];
  if (invoice.kind !== 'hari-h') {
    const extra = invoice.discount > 0 || invoice.postEventTotal > 0;
    if (extra) rows.push({ name: 'Subtotal', value: rp(invoice.subtotal) });
    if (invoice.discount > 0) rows.push({ name: 'Diskon', value: `− ${rp(invoice.discount)}` });
    if (invoice.postEventTotal > 0) rows.push({ name: 'Tagihan hari-H', value: rp(invoice.postEventTotal) });
    rows.push({ name: 'Total', value: rp(invoice.total), strong: true });
    invoice.payments.forEach(p => rows.push({ name: `${p.label}${p.date ? ` · ${formatDateShort(p.date)}` : ''}`, value: `− ${rp(p.amount)}` }));
  }
  const rowHeight = gap(16, 14.5);
  need(rows.length * rowHeight + 86);
  y += gap(8, 5);
  rows.forEach(r => {
    y += rowHeight;
    text(r.name, RIGHT - 104, y, { font: r.strong ? 'number' : 'body', color: r.strong ? INK : MUTED, align: 'right' });
    text(r.value, RIGHT, y, { font: r.strong ? 'number' : 'body', size: r.strong ? 10 : 9, color: r.strong ? INK : MUTED, align: 'right' });
  });

  // Yang harus dibayar
  y += gap(22, 14);
  rule(y, INK);
  const lunas = invoice.status === 'lunas';
  text(rp(invoice.amountDue), RIGHT, y + 41, { font: 'display', size: 38, color: INK, align: 'right' });
  label(invoice.amountDueLabel, LEFT, y + 24, { color: INK });
  const status = STATUS[invoice.status].toUpperCase();
  const pillWidth = textWidth(status, 'label', 6, 1.2) + 18;
  add({ type: 'pill', x: LEFT, y: y + 33, w: pillWidth, h: 15, color: lunas ? INK : '#D4D4D8' });
  text(status, LEFT + 9, y + 42.7, { font: 'label', size: 6, tracking: 1.2, color: lunas ? INK : MUTED });
  y += 60;
  rule(y);

  // Pembayaran & ketentuan
  const banks = [
    [settings.bankName, settings.bankAccount, settings.bankAccountName],
    [settings.secondaryBankName, settings.secondaryBankAccount, settings.secondaryBankAccountName]
  ].filter(([name, account]) => name && account) as string[][];
  const COL = LEFT + 196;
  const terms = wrap(settings.termsAndConditions || '', RIGHT - COL, 'body', 8);
  const noteLines = wrap(note || settings.invoiceNotes || '', RIGHT - COL, 'displayItalic', 11.5);
  const noteHeight = noteLines.length ? 10 + noteLines.length * 14 : 0;
  const rightHeight = (terms.length ? 16 + terms.length * 12 : 0) + noteHeight;
  // Ketentuan yang sangat panjang boleh berlanjut ke halaman berikutnya
  need(Math.min(gap(26, 22) + Math.max(banks.length * 46, rightHeight), BOTTOM - TOP - 60));
  y += gap(26, 22);
  if (banks.length) {
    label('Pembayaran', LEFT, y);
    banks.forEach(([name, account, holder], i) => {
      const at = y + 17 + i * 46;
      text(name, LEFT, at, { color: MUTED });
      text(account, LEFT, at + 14.5, { font: 'number', size: 11, color: INK, tracking: 0.4 });
      if (holder) text(`a.n. ${holder}`, LEFT, at + 27.5, { size: 8.5, color: MUTED });
    });
  }
  if (terms.length) {
    label('Ketentuan', COL, y);
    y += 16;
    terms.forEach(t => {
      need(12);
      text(t, COL, y, { size: 8 });
      y += 12;
    });
  }
  if (noteLines.length) {
    need(noteHeight);
    y += terms.length ? 10 : 2;
    noteLines.forEach(l => {
      text(l, COL, y, { font: 'displayItalic', size: 11.5, color: TEXT });
      y += 14;
    });
  }

  // Penutup di setiap halaman: pengirim di kiri, kontak di kanan
  const info = [
    [settings.companyPhone && `WA ${settings.companyPhone}`, settings.companyEmail].filter(Boolean).join('   ·   '),
    [settings.instagram, (settings.companyAddress || '').replace(/\s*\r?\n\s*/g, ', ')].filter(Boolean).join('   ·   ')
  ];
  pages.forEach((ops, i) => {
    const base = PAGE.height - 76;
    const push = (o: Op) => ops.push(o);
    const put = (value: string, x: number, b: number, font: FontKey, s: number, color: string, tracking = 0, right = false) => {
      const t = clean(value, font);
      if (t) push({ type: 'text', x: right ? x - textWidth(t, font, s, tracking) : x, y: b, text: t, font, size: s, color, tracking });
    };
    push({ type: 'line', x1: LEFT, x2: RIGHT, y1: base, y2: base, color: LINE, width: 0.6 });
    push({ type: 'symbol', x: LEFT, y: base + 14, h: 25, color: INK });
    put(brandName(settings.signatureName || settings.companyName), LEFT + 29, base + 25, 'display', 15, INK);
    put((settings.signatureRole || 'Finance & Operation').toUpperCase(), LEFT + 29, base + 37, 'label', 6, MUTED, 1.4);
    // Alamat panjang dipotong supaya tidak menabrak nama pengirim
    info.forEach((v, n) => put(wrap(v, 290, 'body', 8)[0] || '', RIGHT, base + 24 + n * 12.5, 'body', 8, MUTED, 0, true));
    if (pages.length > 1) put(`${i + 1} / ${pages.length}`, RIGHT, PAGE.height - 22, 'body', 7, SUBTLE, 0, true);
  });
  return pages;
}
