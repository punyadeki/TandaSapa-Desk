import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { InvoiceSettings, Project } from '../../types';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Field, Input, Textarea } from '../../components/ui/Field';
import { useFeedback } from '../../components/ui/Feedback';
import { buildInvoice } from '../../features/invoice/invoiceModel';
import { InvoiceDocument } from '../../features/invoice/InvoiceDocument';
import { INITIAL_INVOICE_SETTINGS } from '../../data/initialData';
import { readImageFile } from '../../utils/image';
import { isoToday, toIsoDate } from '../../utils/status';

interface InvoiceSettingsPageProps {
  settings: InvoiceSettings;
  onSave: (settings: InvoiceSettings) => void;
  /** Used to render a realistic preview */
  sampleProject?: Project;
}

const DEMO_PROJECT = {
  id: 'demo',
  no: 1,
  client: 'Putri & Aldi',
  clientContact: '0812-3456-7890',
  eventDate: toIsoDate(new Date(Date.now() + 30 * 86_400_000)),
  startTime: '18:30',
  venue: 'JW Marriott Surabaya',
  packageName: 'Standard',
  serviceType: 'Paket Digital Guestbook',
  guestCount: 300,
  baseQuota: 200,
  basePrice: 2_800_000,
  addonQuotaBlocks: 2,
  addonQuotaPrice: 300_000,
  dpAmount: 930_000,
  dpDate: isoToday(),
  totalFinal: 3_100_000
} as unknown as Project;

export const InvoiceSettingsPage: React.FC<InvoiceSettingsPageProps> = ({ settings, onSave, sampleProject }) => {
  const { toast, confirm } = useFeedback();
  const [draft, setDraft] = useState<InvoiceSettings>(settings);

  // Adopt settings arriving from another device, unless the user has unsaved edits
  const lastSettings = useRef(settings);
  useEffect(() => {
    setDraft(d => (JSON.stringify(d) === JSON.stringify(lastSettings.current) ? settings : d));
    lastSettings.current = settings;
  }, [settings]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);
  const set = <K extends keyof InvoiceSettings>(key: K, value: InvoiceSettings[K]) => setDraft(d => ({ ...d, [key]: value }));

  const upload = async (key: 'logoUrl', file?: File | null, maxSide = 600) => {
    if (!file) return;
    try {
      const url = await readImageFile(file, maxSide);
      setDraft(d => ({ ...d, [key]: url }));
    } catch (e: any) {
      toast(e?.message || 'Gagal membaca gambar', 'error');
    }
  };

  const preview = sampleProject || DEMO_PROJECT;
  const invoice = useMemo(() => buildInvoice(preview, { kind: 'lengkap', paketList: [], addonList: [] }), [preview]);

  const save = () => {
    onSave(draft);
    toast('Template invoice tersimpan & tersinkron');
  };

  const reset = async () => {
    const ok = await confirm({ title: 'Kembalikan ke default?', message: 'Identitas, ketentuan dan pengirim kembali ke template awal Tandasapa. Rekening bank ikut dikosongkan.', danger: true, confirmLabel: 'Kembalikan' });
    if (ok) setDraft(INITIAL_INVOICE_SETTINGS);
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_480px]">
      <div className="space-y-6">
        <Card>
          <CardHeader title="Identitas" accent="usaha" description="Muncul di kop invoice." />
          <div className="grid gap-4 p-5 md:grid-cols-2 md:p-6">
            <Field label="Nama usaha" className="md:col-span-2">{id => <Input id={id} value={draft.companyName} onChange={e => set('companyName', e.target.value)} />}</Field>
            <Field label="Alamat" className="md:col-span-2">
              {id => <Textarea id={id} rows={2} value={draft.companyAddress} onChange={e => set('companyAddress', e.target.value)} />}
            </Field>
            <Field label="WhatsApp">{id => <Input id={id} value={draft.companyPhone} onChange={e => set('companyPhone', e.target.value)} />}</Field>
            <Field label="Email">{id => <Input id={id} type="email" value={draft.companyEmail} onChange={e => set('companyEmail', e.target.value)} />}</Field>
            <Field label="Instagram">{id => <Input id={id} value={draft.instagram || ''} onChange={e => set('instagram', e.target.value)} />}</Field>
            <Field label="Logo">
              {() => (
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-24 items-center justify-center rounded-xl border border-zinc-200 bg-white p-1.5">
                    {draft.logoUrl ? <img src={draft.logoUrl} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-[10px] text-zinc-400">Tanpa logo</span>}
                  </div>
                  <FileButton label="Ganti" onFile={f => upload('logoUrl', f)} />
                  {draft.logoUrl !== '/tanda-sapa-mark.png' && (
                    <Button size="sm" variant="ghost" onClick={() => set('logoUrl', '/tanda-sapa-mark.png')}>
                      Logo bawaan
                    </Button>
                  )}
                </div>
              )}
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Rekening" accent="pembayaran" description="Wajib diisi sebelum invoice dikirim ke klien." />
          <div className="grid gap-4 p-5 md:grid-cols-3 md:p-6">
            <Field label="Bank utama">{id => <Input id={id} value={draft.bankName} onChange={e => set('bankName', e.target.value)} placeholder="BCA" />}</Field>
            <Field label="Nomor rekening">{id => <Input id={id} value={draft.bankAccount} onChange={e => set('bankAccount', e.target.value)} className="font-mono" />}</Field>
            <Field label="Atas nama">{id => <Input id={id} value={draft.bankAccountName} onChange={e => set('bankAccountName', e.target.value)} />}</Field>
            <Field label="Bank kedua">{id => <Input id={id} value={draft.secondaryBankName || ''} onChange={e => set('secondaryBankName', e.target.value)} placeholder="Opsional" />}</Field>
            <Field label="Nomor rekening">{id => <Input id={id} value={draft.secondaryBankAccount || ''} onChange={e => set('secondaryBankAccount', e.target.value)} className="font-mono" />}</Field>
            <Field label="Atas nama">{id => <Input id={id} value={draft.secondaryBankAccountName || ''} onChange={e => set('secondaryBankAccountName', e.target.value)} />}</Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Pengirim" accent="invoice" description="Tampil di kiri bawah, tanpa tanda tangan dan stempel." />
          <div className="grid gap-4 p-5 md:grid-cols-2 md:p-6">
            <Field label="Nama">{id => <Input id={id} value={draft.signatureName || ''} onChange={e => set('signatureName', e.target.value)} />}</Field>
            <Field label="Bagian">{id => <Input id={id} value={draft.signatureRole || ''} onChange={e => set('signatureRole', e.target.value)} />}</Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Ketentuan" accent="& catatan" />
          <div className="grid gap-4 p-5 md:p-6">
            <Field label="Syarat & ketentuan">{id => <Textarea id={id} rows={5} value={draft.termsAndConditions} onChange={e => set('termsAndConditions', e.target.value)} />}</Field>
            <Field label="Catatan default di invoice">{id => <Textarea id={id} rows={2} value={draft.invoiceNotes || ''} onChange={e => set('invoiceNotes', e.target.value)} />}</Field>
          </div>
        </Card>

        <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-full border border-zinc-200 bg-white/90 px-4 py-2.5 shadow-lg backdrop-blur-md">
          <span className="text-xs text-zinc-500">{dirty ? 'Ada perubahan belum disimpan' : 'Semua perubahan tersimpan'}</span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={reset}>
              Default
            </Button>
            {dirty && (
              <Button variant="ghost" size="sm" onClick={() => setDraft(settings)}>
                Batalkan
              </Button>
            )}
            <Button variant="primary" size="sm" disabled={!dirty} onClick={save}>
              Simpan
            </Button>
          </div>
        </div>
      </div>

      {/* Live preview */}
      <div className="space-y-4 xl:sticky xl:top-4 xl:self-start">
        <div className="hidden rounded-3xl bg-zinc-200/50 p-4 xl:block">
          <InvoiceDocument project={preview} invoice={invoice} settings={draft} />
        </div>
      </div>
    </div>
  );
};

const FileButton: React.FC<{ label: string; onFile: (file: File | null) => void }> = ({ label, onFile }) => (
  <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-400">
    <ImagePlus className="h-3.5 w-3.5" />
    {label}
    <input type="file" accept="image/*" className="sr-only" onChange={e => onFile(e.target.files?.[0] || null)} />
  </label>
);
