import React from 'react';
import { InvoiceSettings, Project } from '../../types';
import { formatCurrencyIDR } from '../../utils/formatters';
import { formatDateLong, formatDateShort } from '../../utils/status';
import { InvoiceLine, InvoiceModel } from './invoiceModel';
import { SignatureBlock } from './Seal';

interface InvoiceDocumentProps {
  project: Project;
  invoice: InvoiceModel;
  settings: InvoiceSettings;
  note?: string;
}

const rp = formatCurrencyIDR;

const STAMP_TEXT: Record<NonNullable<InvoiceModel['stamp']>, { title: string; sub: string; className: string }> = {
  lunas: { title: 'Lunas', sub: 'Pembayaran diterima', className: 'border-emerald-700 text-emerald-700' },
  dp: { title: 'DP diterima', sub: 'Uang muka tercatat', className: 'border-zinc-800 text-zinc-800' },
  tagihan: { title: 'Menunggu pembayaran', sub: 'Belum dilunasi', className: 'border-amber-700 text-amber-700' }
};

/** A4 client document. Monochrome, serif display type — mirrors the tandasapa.id identity. */
export const InvoiceDocument: React.FC<InvoiceDocumentProps> = ({ project, invoice, settings, note }) => {
  const banks = [
    { name: settings.bankName, account: settings.bankAccount, holder: settings.bankAccountName },
    { name: settings.secondaryBankName, account: settings.secondaryBankAccount, holder: settings.secondaryBankAccountName }
  ].filter(b => b.name && b.account);
  const showLines = invoice.kind === 'hari-h' ? invoice.postEventLines : invoice.lines;
  const stamp = invoice.stamp ? STAMP_TEXT[invoice.stamp] : null;
  const contact = [settings.companyPhone && `WA ${settings.companyPhone}`, settings.companyEmail, settings.instagram].filter(Boolean).join('  ·  ');

  return (
    <article id="printable-invoice" className="relative mx-auto w-full max-w-[820px] bg-white px-8 py-10 text-zinc-800 shadow-xl shadow-zinc-900/5 sm:px-12 sm:py-14 print:max-w-none print:p-0 print:shadow-none">
      {stamp && (
        <div className={`pointer-events-none absolute right-10 top-44 rotate-[-12deg] rounded-md border-[3px] border-double px-4 py-1.5 text-center opacity-80 sm:right-14 print:hidden ${stamp.className}`}>
          <p className="text-base font-bold uppercase tracking-[0.2em]">{stamp.title}</p>
          <p className="text-[8px] uppercase tracking-[0.25em]">{stamp.sub}</p>
        </div>
      )}

      {/* Letterhead */}
      <header className="flex flex-col gap-6 border-b border-zinc-900 pb-8 sm:flex-row sm:items-start sm:justify-between">
        <div>
          {settings.logoUrl ? (
            <img src={settings.logoUrl} alt={settings.companyName} className="h-12 w-auto max-w-[160px] object-contain" onError={e => (e.currentTarget.style.display = 'none')} />
          ) : (
            <p className="font-serif text-2xl">{settings.companyName}</p>
          )}
          {settings.tagline && <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">{settings.tagline}</p>}
          <p className="mt-2 max-w-xs whitespace-pre-line text-[11px] leading-relaxed text-zinc-500">{settings.companyAddress}</p>
          {contact && <p className="text-[11px] text-zinc-500">{contact}</p>}
        </div>
        <div className="sm:text-right">
          <h1 className="font-serif text-4xl font-normal leading-none text-zinc-900">
            {invoice.title.split(' ')[0]}
            {invoice.title.includes(' ') && <span className="italic text-zinc-400"> {invoice.title.split(' ').slice(1).join(' ')}</span>}
          </h1>
          <p className="mt-3 font-mono text-xs text-zinc-900">{invoice.number}</p>
          <dl className="mt-3 space-y-0.5 text-[11px] text-zinc-500">
            <div className="flex gap-2 sm:justify-end">
              <dt>Tanggal</dt>
              <dd className="text-zinc-800">{formatDateShort(invoice.issueDate)}</dd>
            </div>
            <div className="flex gap-2 sm:justify-end">
              <dt>Jatuh tempo</dt>
              <dd className="font-semibold text-zinc-900">{formatDateShort(invoice.dueDate)}</dd>
            </div>
          </dl>
        </div>
      </header>

      {/* Parties */}
      <section className="grid gap-6 py-8 sm:grid-cols-2">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">Ditagihkan kepada</p>
          <p className="mt-2 font-serif text-xl text-zinc-900">{project.client}</p>
          {project.clientContact && <p className="mt-1 text-xs text-zinc-500">{project.clientContact}</p>}
          {project.weddingOrganizer && <p className="text-xs text-zinc-500">WO: {project.weddingOrganizer}</p>}
        </div>
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">Acara</p>
          <p className="mt-2 text-sm text-zinc-900">{project.eventDate ? formatDateLong(project.eventDate) : 'Tanggal menyusul'}</p>
          <p className="text-xs text-zinc-500">
            {project.startTime ? `${project.startTime} WIB · ` : ''}
            {project.venue || 'Venue menyusul'}
          </p>
          <p className="text-xs text-zinc-500">{project.guestCount ? `${project.guestCount} tamu` : ''}</p>
        </div>
      </section>

      {/* Items */}
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-y border-zinc-200 text-[9px] font-bold uppercase tracking-[0.18em] text-zinc-400">
            <th className="py-2.5 pr-3 text-left">Layanan</th>
            <th className="w-28 px-3 py-2.5 text-right">Jumlah</th>
            <th className="w-32 py-2.5 pl-3 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {showLines.map((l, i) => (
            <LineRow key={i} line={l} />
          ))}
          {invoice.kind !== 'hari-h' && invoice.postEventLines.length > 0 && (
            <>
              <tr>
                <td colSpan={3} className="pb-1 pt-5 text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                  Tagihan hari-H
                </td>
              </tr>
              {invoice.postEventLines.map((l, i) => (
                <LineRow key={`p${i}`} line={l} />
              ))}
            </>
          )}
        </tbody>
      </table>

      {/* Totals */}
      <section className="relative mt-6 flex justify-end">
        {/* Di kertas cap pindah ke ruang kosong di samping total, supaya tidak menutupi tanggal */}
        {stamp && (
          <div className={`absolute left-10 top-3 hidden rotate-[-12deg] rounded-md border-[3px] border-double px-4 py-1.5 text-center opacity-80 print:block ${stamp.className}`}>
            <p className="text-base font-bold uppercase tracking-[0.2em]">{stamp.title}</p>
            <p className="text-[8px] uppercase tracking-[0.25em]">{stamp.sub}</p>
          </div>
        )}
        <dl className="w-full max-w-xs space-y-1.5 text-xs">
          {invoice.kind !== 'hari-h' && (
            <>
              <Row label="Subtotal" value={rp(invoice.subtotal)} />
              {invoice.discount > 0 && <Row label="Diskon" value={`− ${rp(invoice.discount)}`} />}
              {invoice.postEventTotal > 0 && <Row label="Tagihan hari-H" value={rp(invoice.postEventTotal)} />}
              <Row label="Total" value={rp(invoice.total)} strong />
              {invoice.payments.map(p => (
                <Row key={p.label} label={`${p.label}${p.date ? ` · ${formatDateShort(p.date)}` : ''}`} value={`− ${rp(p.amount)}`} muted />
              ))}
            </>
          )}
          <div className="mt-3 flex items-baseline justify-between border-t border-zinc-900 pt-3">
            <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-900">{invoice.amountDueLabel}</dt>
            <dd className="font-serif text-2xl text-zinc-900">{rp(invoice.amountDue)}</dd>
          </div>
        </dl>
      </section>

      {/* Payment + signature */}
      <section className="mt-10 grid gap-8 border-t border-zinc-200 pt-8 sm:grid-cols-2">
        <div className="space-y-5">
          {banks.length > 0 ? (
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">Pembayaran</p>
              <div className="mt-2 space-y-2">
                {banks.map(b => (
                  <div key={b.account}>
                    <p className="text-xs font-semibold text-zinc-900">{b.name}</p>
                    <p className="font-mono text-sm tracking-wide text-zinc-900">{b.account}</p>
                    {b.holder && <p className="text-[11px] text-zinc-500">a.n. {b.holder}</p>}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-amber-300 p-3 text-[11px] text-amber-700 print:hidden">Rekening bank belum diisi — lengkapi di Pengaturan → Invoice.</p>
          )}
          {settings.termsAndConditions && (
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">Ketentuan</p>
              <p className="mt-2 whitespace-pre-line text-[10px] leading-relaxed text-zinc-500">{settings.termsAndConditions}</p>
            </div>
          )}
          {(note || settings.invoiceNotes) && <p className="text-[11px] italic leading-relaxed text-zinc-500">{note || settings.invoiceNotes}</p>}
        </div>

        <div className="flex flex-col items-center text-center sm:items-end sm:text-right">
          <div className="w-56 text-center">
            <p className="text-[11px] text-zinc-500">{settings.signatureTitle || 'Hormat kami,'}</p>
            <SignatureBlock settings={settings} />
            <div className="border-t border-zinc-900 pt-2">
              <p className="text-xs font-semibold text-zinc-900">{settings.signatureName || settings.companyName}</p>
              {settings.signatureRole && <p className="text-[10px] text-zinc-500">{settings.signatureRole}</p>}
            </div>
          </div>
        </div>
      </section>

      <footer className="mt-12 text-center text-[9px] uppercase tracking-[0.3em] text-zinc-300">{settings.companyName} · The Art of Arriving</footer>
    </article>
  );
};

const LineRow: React.FC<{ line: InvoiceLine }> = ({ line }) => (
  <tr className="align-top">
    <td className="py-3 pr-3">
      <p className="text-[13px] text-zinc-900">{line.description}</p>
      {line.detail && <p className="mt-0.5 max-w-md text-[11px] leading-relaxed text-zinc-500">{line.detail}</p>}
    </td>
    <td className="px-3 py-3 text-right text-zinc-500">
      <p>{line.qty}</p>
      {line.unitPrice !== undefined && line.qty !== '1 paket' && line.qty !== '1' && <p className="font-mono text-[10px] text-zinc-400">@ {rp(line.unitPrice)}</p>}
    </td>
    <td className="py-3 pl-3 text-right font-mono text-zinc-900">{rp(line.amount)}</td>
  </tr>
);

const Row: React.FC<{ label: string; value: string; strong?: boolean; muted?: boolean }> = ({ label, value, strong, muted }) => (
  <div className={`flex items-baseline justify-between gap-4 ${muted ? 'text-zinc-400' : 'text-zinc-600'}`}>
    <dt className={strong ? 'font-semibold text-zinc-900' : ''}>{label}</dt>
    <dd className={`font-mono ${strong ? 'font-semibold text-zinc-900' : ''}`}>{value}</dd>
  </div>
);
