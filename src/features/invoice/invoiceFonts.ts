import fontkit from '@pdf-lib/fontkit';
import cormorant from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-400-normal.woff?inline';
import cormorantItalic from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-400-italic.woff?inline';
import playfair from '@fontsource/playfair-display/files/playfair-display-latin-400-normal.woff?inline';
import interLight from '@fontsource/inter/files/inter-latin-300-normal.woff?inline';
import interMedium from '@fontsource/inter/files/inter-latin-500-normal.woff?inline';
import interBold from '@fontsource/inter/files/inter-latin-600-normal.woff?inline';

/** Font invoice. Ditanam sebagai data supaya PDF bisa dibuat offline dan ukurannya sama dengan pratinjau */
export type FontKey = 'display' | 'displayItalic' | 'title' | 'body' | 'number' | 'label';

const SOURCES: Record<FontKey, string> = {
  display: cormorant,
  displayItalic: cormorantItalic,
  title: playfair,
  body: interLight,
  number: interMedium,
  label: interBold
};

/** Angka sejajar (lining), tanpa ligatur, supaya jumlah huruf = jumlah glyph */
export const FEATURES = { lnum: true, liga: false, clig: false, calt: false, dlig: false };

export function dataUrlBytes(url: string): Uint8Array {
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const FONT_BYTES = Object.fromEntries(Object.entries(SOURCES).map(([k, v]) => [k, dataUrlBytes(v)])) as Record<FontKey, Uint8Array>;
const FONTS = Object.fromEntries(Object.entries(FONT_BYTES).map(([k, b]) => [k, fontkit.create(b as any)])) as unknown as Record<FontKey, any>;

/** Nama keluarga untuk pratinjau; dimuat dari data yang sama persis dengan PDF */
export const cssFamily = (key: FontKey) => `invoice-${key}`;
let loaded: Promise<unknown> | null = null;
export const loadPreviewFonts = () =>
  (loaded ??= Promise.all(
    (Object.keys(SOURCES) as FontKey[]).map(async k => {
      const face = new FontFace(cssFamily(k), FONT_BYTES[k] as BufferSource);
      document.fonts.add(await face.load());
    })
  ));

/** Huruf yang tidak ada di font diganti huruf dasarnya; emoji dan simbol lain dibuang */
export function clean(text: string, key: FontKey): string {
  const has = (c: string) => FONTS[key].hasGlyphForCodePoint(c.codePointAt(0)!);
  return [...String(text ?? '').normalize('NFC').replace(/[\u00a0\t]/g, ' ')]
    .map(c => (has(c) ? c : [...c.normalize('NFD')].filter(x => has(x) && !/\p{M}/u.test(x)).join('')))
    .join('');
}

export interface Glyphs {
  /** Selisih kerning tiap glyph, per 1000 em */
  kerning: number[];
  /** Lebar per 1 pt ukuran huruf */
  width: number;
}
// Teks yang sama diukur berkali-kali saat mencari jarak yang pas dan saat mengetik catatan
const shaped = new Map<string, Glyphs>();
export function shape(text: string, key: FontKey): Glyphs {
  const id = `${key}|${text}`;
  let glyphs = shaped.get(id);
  if (!glyphs) {
    if (shaped.size > 5000) shaped.clear();
    shaped.set(id, (glyphs = measure(text, key)));
  }
  return glyphs;
}
function measure(text: string, key: FontKey): Glyphs {
  const f = FONTS[key];
  const run = f.layout(text, FEATURES);
  const kerning = run.glyphs.map((g: any, i: number) => ((run.positions[i].xAdvance - g.advanceWidth) * 1000) / f.unitsPerEm);
  return { kerning, width: run.positions.reduce((s: number, p: any) => s + p.xAdvance, 0) / f.unitsPerEm };
}

export const textWidth = (text: string, key: FontKey, size: number, tracking = 0) => (text ? shape(text, key).width * size + tracking * ([...text].length - 1) : 0);
