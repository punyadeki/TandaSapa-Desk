import React, { useEffect, useMemo, useState } from 'react';
import logoUrl from '../../assets/tandasapa-logo.png?inline';
import { InvoiceSettings, Project } from '../../types';
import { InvoiceModel } from './invoiceModel';
import { cssFamily, loadPreviewFonts } from './invoiceFonts';
import { layoutInvoice, Logo, Op, PAGE } from './invoiceLayout';
import { invoiceFileName, pillPath, renderInvoicePdf, saveInvoicePdf, SYMBOL_PATHS } from './invoicePdf';

export interface InvoiceSheetProps {
  project: Project;
  invoice: InvoiceModel;
  settings: InvoiceSettings;
  note?: string;
}

/** Logo bawaan memakai versi resolusi tinggi; logo unggahan diubah ke PNG supaya bisa ditanam di PDF */
const logos = new Map<string, Promise<Logo | null>>();
function loadLogo(url?: string): Promise<Logo | null> {
  if (!url) return Promise.resolve(null);
  const src = url === '/tanda-sapa-mark.png' ? logoUrl : url;
  let logo = logos.get(src);
  if (!logo) {
    logo = new Promise<Logo | null>(resolve => {
      const img = new Image();
      img.onerror = () => resolve(null);
      img.onload = () => {
        const { naturalWidth: width, naturalHeight: height } = img;
        if (!width || !height) return resolve(null);
        if (src.startsWith('data:image/png')) return resolve({ src, width, height });
        try {
          const canvas = Object.assign(document.createElement('canvas'), { width, height });
          canvas.getContext('2d')!.drawImage(img, 0, 0);
          resolve({ src: canvas.toDataURL('image/png'), width, height });
        } catch {
          resolve(null); // gambar dari situs lain tidak boleh disalin
        }
      };
      img.src = src;
    });
    logos.set(src, logo);
  }
  return logo;
}

/** Buat PDF lalu simpan ke Downloads. Mengembalikan nama file */
export async function saveInvoice(props: InvoiceSheetProps): Promise<string> {
  const pages = layoutInvoice({ ...props, logo: await loadLogo(props.settings.logoUrl) });
  const name = invoiceFileName(props.invoice.number, props.project.client);
  return saveInvoicePdf(name, await renderInvoicePdf(pages, { title: name.replace(/\.pdf$/, ''), author: 'TandaSapa' }));
}

/** Pratinjau A4: gambar yang sama persis dengan isi PDF */
const InvoiceSheet: React.FC<InvoiceSheetProps> = ({ project, invoice, settings, note }) => {
  const [logo, setLogo] = useState<Logo | null | undefined>();
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let live = true;
    loadLogo(settings.logoUrl).then(l => live && setLogo(l));
    return () => {
      live = false;
    };
  }, [settings.logoUrl]);
  useEffect(() => {
    loadPreviewFonts().finally(() => setFontsReady(true));
  }, []);
  const pages = useMemo(() => (logo === undefined ? [] : layoutInvoice({ project, invoice, settings, note, logo })), [project, invoice, settings, note, logo]);

  if (!fontsReady || !pages.length) return <SheetPlaceholder />;
  return (
    <div className="mx-auto w-full max-w-[820px] space-y-6">
      {pages.map((ops, i) => (
        <svg key={i} viewBox={`0 0 ${PAGE.width} ${PAGE.height}`} role="img" aria-label={`${invoice.title} ${invoice.number}, halaman ${i + 1}`} className="block w-full bg-white shadow-xl shadow-zinc-900/5">
          {ops.map((op, n) => (
            <Shape key={n} op={op} />
          ))}
        </svg>
      ))}
    </div>
  );
};
export default InvoiceSheet;

const SheetPlaceholder: React.FC = () => <div className="mx-auto aspect-[210/297] w-full max-w-[820px] animate-pulse bg-white shadow-xl shadow-zinc-900/5" />;

const Shape: React.FC<{ op: Op }> = ({ op }) => {
  switch (op.type) {
    case 'text':
      return (
        <text
          x={op.x}
          y={op.y}
          fill={op.color}
          fontSize={op.size}
          style={{ fontFamily: cssFamily(op.font), letterSpacing: op.tracking, fontVariantLigatures: 'none', fontVariantNumeric: 'lining-nums', whiteSpace: 'pre' }}
        >
          {op.text}
        </text>
      );
    case 'line':
      return <line x1={op.x1} y1={op.y1} x2={op.x2} y2={op.y2} stroke={op.color} strokeWidth={op.width} />;
    case 'image':
      return <image href={op.src} x={op.x} y={op.y} width={op.w} height={op.h} />;
    case 'pill':
      return <path d={pillPath(op.w, op.h)} transform={`translate(${op.x} ${op.y})`} fill="none" stroke={op.color} strokeWidth={0.6} />;
    case 'symbol':
      return (
        <g transform={`translate(${op.x} ${op.y}) scale(${op.h / 126})`} fill="none" stroke={op.color} strokeWidth={10} strokeLinecap="round">
          {SYMBOL_PATHS.map(d => (
            <path key={d} d={d} />
          ))}
        </g>
      );
  }
};
