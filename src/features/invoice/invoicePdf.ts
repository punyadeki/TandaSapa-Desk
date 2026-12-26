import { invoke } from '@tauri-apps/api/core';
import fontkit from '@pdf-lib/fontkit';
import { LineCapStyle, PDFArray, PDFDocument, PDFFont, PDFHexString, PDFImage, PDFOperator, PDFPage, popGraphicsState, pushGraphicsState, rgb, setCharacterSpacing } from 'pdf-lib';
import { dataUrlBytes, FEATURES, FontKey, FONT_BYTES, shape } from './invoiceFonts';
import { Op, PAGE } from './invoiceLayout';

const color = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);

export async function renderInvoicePdf(pages: Op[][], meta: { title: string; author: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(meta.title, { showInWindowTitleBar: true });
  doc.setAuthor(meta.author);
  doc.setCreator('TandaSapa Desk');
  doc.setLanguage('id');

  const fonts = new Map<FontKey, PDFFont>();
  const images = new Map<string, PDFImage>();
  for (const op of pages.flat()) {
    if (op.type === 'text' && !fonts.has(op.font)) fonts.set(op.font, await doc.embedFont(FONT_BYTES[op.font], { subset: true, features: FEATURES }));
    if (op.type === 'image' && !images.has(op.src)) images.set(op.src, await doc.embedPng(dataUrlBytes(op.src)));
  }

  for (const ops of pages) {
    const page = doc.addPage([PAGE.width, PAGE.height]);
    for (const op of ops) draw(doc, page, op, fonts, images);
  }
  return doc.save();
}

function draw(doc: PDFDocument, page: PDFPage, op: Op, fonts: Map<FontKey, PDFFont>, images: Map<string, PDFImage>) {
  const H = PAGE.height;
  if (op.type === 'text') {
    const font = fonts.get(op.font)!;
    const name = page.node.newFontDictionary(font.name, font.ref);
    const hex = font.encodeText(op.text).asString();
    // Kerning ditulis sendiri karena pdf-lib mengabaikannya; tanpa ini judul besar terlihat renggang
    const run = PDFArray.withContext(doc.context);
    shape(op.text, op.font).kerning.forEach((k, i) => {
      run.push(PDFHexString.of(hex.slice(i * 4, i * 4 + 4)));
      if (Math.abs(k) > 0.5) run.push(doc.context.obj(-k));
    });
    const c = color(op.color);
    page.pushOperators(
      pushGraphicsState(),
      PDFOperator.of('rg' as any, [c.red, c.green, c.blue].map(n => doc.context.obj(n)) as any),
      setCharacterSpacing(op.tracking),
      PDFOperator.of('BT' as any),
      PDFOperator.of('Tf' as any, [name, doc.context.obj(op.size)] as any),
      PDFOperator.of('Td' as any, [doc.context.obj(op.x), doc.context.obj(H - op.y)] as any),
      PDFOperator.of('TJ' as any, [run] as any),
      PDFOperator.of('ET' as any),
      popGraphicsState()
    );
  } else if (op.type === 'line') {
    page.drawLine({ start: { x: op.x1, y: H - op.y1 }, end: { x: op.x2, y: H - op.y2 }, thickness: op.width, color: color(op.color) });
  } else if (op.type === 'image') {
    page.drawImage(images.get(op.src)!, { x: op.x, y: H - op.y - op.h, width: op.w, height: op.h });
  } else if (op.type === 'pill') {
    page.drawSvgPath(pillPath(op.w, op.h), { x: op.x, y: H - op.y, borderColor: color(op.color), borderWidth: 0.6 });
  } else {
    const scale = op.h / 126;
    for (const d of SYMBOL_PATHS) page.drawSvgPath(d, { x: op.x, y: H - op.y, scale, borderColor: color(op.color), borderWidth: 10, borderLineCap: LineCapStyle.Round });
  }
}

/** Brandmark n–p dari design system TandaSapa (viewBox 0 0 120 160), digeser ke pojok 0,0 */
export const SYMBOL_PATHS = ['M5 53V9', 'M5 29A22 22 0 0 1 49 29V115', 'M49 83A20 20 0 0 1 89 83A20 20 0 0 1 49 83'];
export const pillPath = (w: number, h: number) => {
  const r = h / 2;
  return `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 ${r} 0Z`;
};

/** "INV-TANDASAPA-202612-001 - Putri & Aldi.pdf" */
export const invoiceFileName = (number: string, client: string) =>
  `${number.replace(/\//g, '-')} - ${client || 'Klien'}`.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) + '.pdf';

/** Simpan ke folder Downloads lalu buka. Mengembalikan nama file yang dipakai */
export const saveInvoicePdf = (name: string, bytes: Uint8Array) => invoke<string>('simpan_pdf', { nama: name, isi: Array.from(bytes) });
