import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Copy, FileDown, Wallet, Settings2, ReceiptText } from 'lucide-react';
import { InvoiceDraft, InvoiceSettings, MasterAddon, MasterPaket, Project } from '../../types';
import { Card, EmptyState, Segmented } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { useFeedback } from '../../components/ui/Feedback';
import { buildInvoice, defaultDueDate, INVOICE_KINDS, InvoiceKind, invoiceWhatsAppText } from '../../features/invoice/invoiceModel';
import { InvoiceDocument, saveInvoice } from '../../features/invoice/InvoiceDocument';
import { formatCurrencyIDR } from '../../utils/formatters';
import { formatDateShort, isCancelled, isoToday, paymentLabel } from '../../utils/status';

interface InvoicePageProps {
  projects: Project[];
  projectId?: string;
  settings: InvoiceSettings;
  paketList: MasterPaket[];
  addonList: MasterAddon[];
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
}

export const InvoicePage: React.FC<InvoicePageProps> = ({ projects, projectId, settings, paketList, addonList, onUpdateProject }) => {
  const navigate = useNavigate();
  const [, setSearchParams] = useSearchParams();
  const { toast } = useFeedback();

  const options = useMemo(
    () => [...projects].filter(p => !isCancelled(p)).sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || '')),
    [projects]
  );
  const project = projects.find(p => p.id === projectId) || options[0];

  const [kind, setKind] = useState<InvoiceKind>('lengkap');
  const [saving, setSaving] = useState(false);
  /** Yang sedang diketik, sebelum tersimpan ke project */
  const [draft, setDraft] = useState<InvoiceDraft>({});
  const draftRef = useRef(draft);
  draftRef.current = draft;
  // Tahun yang baru separuh diketik (mis. 0002) belum boleh disimpan
  const typing = [draft.issueDate, draft.dueDate].some(d => d && d < '2000');

  // Sensible default document type per client
  useEffect(() => {
    if (!project) return;
    const sisa = project.sisaTagihanTotal || 0;
    const post = project.biayaTambahanPascaAcara || 0;
    setKind((project.dpAmount || 0) === 0 ? 'dp' : post > 0 && sisa > 0 ? 'hari-h' : 'lengkap');
  }, [project?.id]);

  // Isian tersimpan sendiri per klien & jenis tagihan, sesaat setelah berhenti mengetik
  const pending = useRef<{ project: Project; kind: InvoiceKind; draft: InvoiceDraft } | null>(null);
  const flush = useRef(() => {});
  flush.current = () => {
    const p = pending.current;
    pending.current = null;
    if (!p) return;
    const latest = projects.find(x => x.id === p.project.id) || p.project;
    const next: InvoiceDraft = { ...latest.invoices?.[p.kind], ...p.draft };
    (Object.keys(next) as (keyof InvoiceDraft)[]).forEach(k => !next[k] && delete next[k]);
    onUpdateProject(latest.id, { invoices: { ...latest.invoices, [p.kind]: next } });
  };
  useEffect(() => {
    if (typing) return;
    const timer = setTimeout(() => {
      if (!pending.current) return;
      flush.current();
      setDraft({});
    }, 700);
    return () => clearTimeout(timer);
  }, [draft, typing]);
  // Pindah klien, jenis tagihan atau halaman: simpan dulu yang belum tersimpan
  useEffect(
    () => () => {
      flush.current();
      setDraft({});
    },
    [project?.id, kind]
  );
  const edit = (patch: InvoiceDraft) => {
    if (!project) return;
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    setDraft(next);
    const complete = Object.fromEntries(Object.entries(next).filter(([k, v]) => k === 'note' || !v || v >= '2000')) as InvoiceDraft;
    pending.current = { project, kind, draft: complete };
  };

  if (!project) {
    return (
      <Card>
        <EmptyState icon={ReceiptText} title="Belum ada" accent="project." description="Invoice dibuat dari data project. Tambahkan klien lewat tombol “Project baru”." />
      </Card>
    );
  }

  const saved: InvoiceDraft = { ...project.invoices?.[kind], ...draft };
  const issueDate = saved.issueDate || isoToday();
  const autoDue = defaultDueDate(kind, project.eventDate, issueDate);
  const dueDate = saved.dueDate || autoDue;
  const note = saved.note || '';
  const invoice = buildInvoice(project, { kind, issueDate, dueDate, paketList, addonList });

  const savePdf = async () => {
    setSaving(true);
    try {
      const file = await saveInvoice({ project, invoice, settings, note });
      // Tanggal terbit dikunci, supaya nomor invoice yang sudah dipegang klien tidak berubah bulan depan
      if (!project.invoices?.[kind]?.issueDate) edit({ issueDate });
      toast(`Tersimpan di Downloads: ${file}`);
    } catch (e) {
      console.error('Gagal membuat PDF:', e);
      toast(`Gagal membuat PDF: ${e instanceof Error ? e.message : e}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const copyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(invoiceWhatsAppText(project, invoice, settings, note));
      toast('Teks tagihan tersalin — tempel di WhatsApp klien');
    } catch {
      toast('Browser menolak akses clipboard', 'error');
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      {/* Controls */}
      <div className="space-y-4 xl:sticky xl:top-4 xl:self-start">
        <Card className="space-y-4 p-5">
          <Field label="Klien">
            {id => (
              <Select id={id} value={project.id} onChange={e => navigate(`/invoice/${e.target.value}`)}>
                {options.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.client} · {p.eventDate ? formatDateShort(p.eventDate) : 'tanpa tanggal'}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-canvas p-3 text-center">
            <Mini label="Total" value={formatCurrencyIDR(project.totalFinal)} />
            <Mini label="Dibayar" value={formatCurrencyIDR(invoice.paid)} />
            <Mini label="Sisa" value={invoice.balance > 0 ? formatCurrencyIDR(invoice.balance) : 'Lunas'} />
          </div>
          <p className="text-[11px] text-zinc-400">Status: {paymentLabel(project.paymentStatus)}</p>
        </Card>

        <Card className="space-y-4 p-5">
          <Field label="Jenis tagihan">
            {() => <Segmented<InvoiceKind> layoutId="inv-kind" size="sm" value={kind} onChange={setKind} options={INVOICE_KINDS.map(k => ({ value: k.value, label: k.label }))} />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tanggal">{id => <Input id={id} type="date" value={issueDate} onChange={e => edit({ issueDate: e.target.value })} />}</Field>
            <Field label="Jatuh tempo">{id => <Input id={id} type="date" value={dueDate} onChange={e => edit({ dueDate: e.target.value })} />}</Field>
          </div>
          <p className="text-[11px] leading-relaxed text-zinc-500">
            {dueDate === autoDue ? (
              kind === 'dp' ? 'Uang muka jatuh tempo saat invoice terbit.' : kind === 'hari-h' ? 'Jatuh tempo di hari acara.' : 'Otomatis H-3 sebelum acara, sesuai ketentuan.'
            ) : (
              <>
                Diubah sendiri.{' '}
                <button type="button" onClick={() => edit({ dueDate: '' })} className="font-semibold text-zinc-900 underline underline-offset-2">
                  Kembalikan ke {formatDateShort(autoDue)}
                </button>
              </>
            )}
          </p>
          <Field label="Catatan untuk klien" hint="Kosongkan untuk memakai catatan default">
            {id => <Textarea id={id} rows={2} value={note} onChange={e => edit({ note: e.target.value })} placeholder={settings.invoiceNotes} />}
          </Field>
        </Card>

        <div className="grid gap-2">
          <Button variant="primary" icon={FileDown} disabled={saving} onClick={savePdf}>
            {saving ? 'Membuat PDF…' : 'Simpan PDF'}
          </Button>
          <Button icon={Copy} onClick={copyWhatsApp}>
            Salin teks WhatsApp
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button icon={Wallet} onClick={() => setSearchParams({ p: project.id })}>
              Catat bayar
            </Button>
            <Link to="/pengaturan/invoice" className="inline-flex items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:border-zinc-400">
              <Settings2 className="h-3.5 w-3.5" /> Template
            </Link>
          </div>
        </div>
      </div>

      {/* Preview */}
      <div className="overflow-x-auto rounded-3xl bg-zinc-200/50 p-3 sm:p-8">
        {!settings.bankAccount && (
          <p className="mx-auto mb-4 max-w-[820px] rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            Rekening bank belum diisi, jadi tidak tampil di invoice. Lengkapi di{' '}
            <Link to="/pengaturan/invoice" className="font-semibold underline">
              Template
            </Link>
            .
          </p>
        )}
        <InvoiceDocument project={project} invoice={invoice} settings={settings} note={note} />
      </div>
    </div>
  );
};

const Mini: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="min-w-0">
    <p className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-400">{label}</p>
    <p className="mt-1 truncate font-mono text-[11px] text-zinc-900">{value}</p>
  </div>
);
