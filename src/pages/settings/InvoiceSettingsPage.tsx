import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, RotateCcw } from 'lucide-react';
import { InvoiceSettings, Project } from '../../types';
import { Card, CardHeader, Segmented } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Field, Input, Select, Switch, Textarea } from '../../components/ui/Field';
import { useFeedback } from '../../components/ui/Feedback';
import { SignatureBlock } from '../../features/invoice/Seal';
import { SignaturePad } from '../../features/invoice/SignaturePad';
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

const SIGN_FONTS = [
  { value: "'Dancing Script', cursive", label: 'Dancing Script' },
  { value: "'Great Vibes', cursive", label: 'Great Vibes' },
  { value: "'Sacramento', cursive", label: 'Sacramento' }
];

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
  basePrice: 3_500_000,
  addonQuotaBlocks: 2,
  addonQuotaPrice: 300_000,
  dpAmount: 1_140_000,
  dpDate: isoToday(),
  totalFinal: 3_800_000
} as unknown as Project;

export const InvoiceSettingsPage: React.FC<InvoiceSettingsPageProps> = ({ settings, onSave, sampleProject }) => {
  const { toast, confirm } = useFeedback();
  const [draft, setDraft] = useState<InvoiceSettings>(settings);
  const [drawing, setDrawing] = useState(false);

  // Adopt settings arriving from another device, unless the user has unsaved edits
  const lastSettings = useRef(settings);
  useEffect(() => {
    setDraft(d => (JSON.stringify(d) === JSON.stringify(lastSettings.current) ? settings : d));
    lastSettings.current = settings;
  }, [settings]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);
  const set = <K extends keyof InvoiceSettings>(key: K, value: InvoiceSettings[K]) => setDraft(d => ({ ...d, [key]: value }));

  const upload = async (key: 'logoUrl' | 'eSignUrl' | 'eStampUrl', file?: File | null, maxSide = 600) => {
    if (!file) return;
    try {
      const url = await readImageFile(file, maxSide);
      setDraft(d => ({ ...d, [key]: url, ...(key === 'eSignUrl' ? { eSignType: 'upload' as const } : {}), ...(key === 'eStampUrl' ? { eStampType: 'upload' as const } : {}) }));
    } catch (e: any) {
      toast(e?.message || 'Gagal membaca gambar', 'error');
    }
  };

  const preview = sampleProject || DEMO_PROJECT;
  const invoice = useMemo(() => buildInvoice(preview, { kind: 'lengkap', stampMode: 'auto', paketList: [], addonList: [] }), [preview]);

  const save = () => {
    onSave(draft);
    toast('Template invoice tersimpan & tersinkron');
  };

  const reset = async () => {
    const ok = await confirm({ title: 'Kembalikan ke default?', message: 'Identitas, ketentuan, tanda tangan dan stempel kembali ke template awal Tandasapa. Rekening bank ikut dikosongkan.', danger: true, confirmLabel: 'Kembalikan' });
    if (ok) setDraft(INITIAL_INVOICE_SETTINGS);
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_480px]">
      <div className="space-y-6">
        <Card>
          <CardHeader title="Identitas" accent="usaha" description="Muncul di kop invoice." />
          <div className="grid gap-4 p-5 md:grid-cols-2 md:p-6">
            <Field label="Nama usaha">{id => <Input id={id} value={draft.companyName} onChange={e => set('companyName', e.target.value)} />}</Field>
            <Field label="Tagline">{id => <Input id={id} value={draft.tagline || ''} onChange={e => set('tagline', e.target.value)} />}</Field>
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
          <CardHeader title="Tanda tangan" accent="& stempel" />
          <div className="space-y-6 p-5 md:p-6">
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Salam penutup">{id => <Input id={id} value={draft.signatureTitle || ''} onChange={e => set('signatureTitle', e.target.value)} />}</Field>
              <Field label="Nama penanda tangan">{id => <Input id={id} value={draft.signatureName || ''} onChange={e => set('signatureName', e.target.value)} />}</Field>
              <Field label="Jabatan">{id => <Input id={id} value={draft.signatureRole || ''} onChange={e => set('signatureRole', e.target.value)} />}</Field>
            </div>

            <div className="space-y-4 border-t border-zinc-100 pt-5">
              <Switch checked={draft.eSignEnabled !== false} onChange={on => set('eSignEnabled', on)} label="Tanda tangan digital" />
              {draft.eSignEnabled !== false && (
                <>
                  <Segmented<'preset' | 'draw' | 'upload'>
                    layoutId="sign-type"
                    size="sm"
                    value={(draft.eSignType || 'preset') as 'preset' | 'draw' | 'upload'}
                    onChange={v => {
                      set('eSignType', v);
                      setDrawing(v === 'draw' && !draft.eSignUrl);
                    }}
                    options={[
                      { value: 'preset', label: 'Ketik' },
                      { value: 'draw', label: 'Gambar' },
                      { value: 'upload', label: 'Upload' }
                    ]}
                  />
                  {(draft.eSignType || 'preset') === 'preset' && (
                    <div className="grid gap-4 md:grid-cols-3">
                      <Field label="Teks">{id => <Input id={id} value={draft.eSignTypedText || ''} onChange={e => set('eSignTypedText', e.target.value)} />}</Field>
                      <Field label="Gaya huruf">
                        {id => (
                          <Select id={id} value={draft.eSignFontFamily || SIGN_FONTS[0].value} onChange={e => set('eSignFontFamily', e.target.value)}>
                            {SIGN_FONTS.map(f => (
                              <option key={f.value} value={f.value}>
                                {f.label}
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                      <Field label="Warna tinta">{id => <Input id={id} type="color" value={draft.eSignColor || '#1C1B19'} onChange={e => set('eSignColor', e.target.value)} className="h-10 p-1" />}</Field>
                    </div>
                  )}
                  {draft.eSignType === 'draw' &&
                    (drawing || !draft.eSignUrl ? (
                      <SignaturePad
                        color={draft.eSignColor || '#1C1B19'}
                        onSave={url => {
                          setDraft(d => ({ ...d, eSignUrl: url, eSignType: 'draw' }));
                          setDrawing(false);
                        }}
                      />
                    ) : (
                      <Button size="sm" icon={RotateCcw} onClick={() => setDrawing(true)}>
                        Gambar ulang
                      </Button>
                    ))}
                  {draft.eSignType === 'upload' && <FileButton label="Upload gambar tanda tangan (PNG transparan)" onFile={f => upload('eSignUrl', f, 500)} />}
                  <div className="grid gap-4 md:grid-cols-3">
                    <Range label="Ukuran" value={draft.eSignScale ?? 100} min={50} max={160} suffix="%" onChange={v => set('eSignScale', v)} />
                    <Range label="Geser kiri–kanan" value={draft.eSignOffsetX ?? 0} min={-80} max={80} onChange={v => set('eSignOffsetX', v)} />
                    <Range label="Geser atas–bawah" value={draft.eSignOffsetY ?? 0} min={-40} max={40} onChange={v => set('eSignOffsetY', v)} />
                  </div>
                </>
              )}
            </div>

            <div className="space-y-4 border-t border-zinc-100 pt-5">
              <Switch checked={draft.eStampEnabled !== false} onChange={on => set('eStampEnabled', on)} label="Stempel digital" />
              {draft.eStampEnabled !== false && (
                <>
                  <Segmented<'preset' | 'upload'>
                    layoutId="stamp-type"
                    size="sm"
                    value={draft.eStampType === 'upload' ? 'upload' : 'preset'}
                    onChange={v => set('eStampType', v)}
                    options={[
                      { value: 'preset', label: 'Stempel bulat' },
                      { value: 'upload', label: 'Upload' }
                    ]}
                  />
                  {draft.eStampType === 'upload' ? (
                    <FileButton label="Upload gambar stempel" onFile={f => upload('eStampUrl', f, 400)} />
                  ) : (
                    <div className="grid gap-4 md:grid-cols-4">
                      <Field label="Teks atas">{id => <Input id={id} value={draft.eStampTextTop || ''} onChange={e => set('eStampTextTop', e.target.value)} />}</Field>
                      <Field label="Teks tengah">{id => <Input id={id} value={draft.eStampTextCenter || ''} onChange={e => set('eStampTextCenter', e.target.value)} />}</Field>
                      <Field label="Teks bawah">{id => <Input id={id} value={draft.eStampTextBottom || ''} onChange={e => set('eStampTextBottom', e.target.value)} />}</Field>
                      <Field label="Warna">{id => <Input id={id} type="color" value={draft.eStampColor || '#1C1B19'} onChange={e => set('eStampColor', e.target.value)} className="h-10 p-1" />}</Field>
                    </div>
                  )}
                  <div className="grid gap-4 md:grid-cols-3">
                    <Range label="Ukuran" value={draft.eStampSize ?? 86} min={60} max={130} suffix="px" onChange={v => set('eStampSize', v)} />
                    <Range label="Rotasi" value={draft.eStampRotation ?? -12} min={-45} max={45} suffix="°" onChange={v => set('eStampRotation', v)} />
                    <Range label="Transparansi" value={draft.eStampOpacity ?? 85} min={30} max={100} suffix="%" onChange={v => set('eStampOpacity', v)} />
                    <Range label="Geser kiri–kanan" value={draft.eStampOffsetX ?? -24} min={-100} max={100} onChange={v => set('eStampOffsetX', v)} />
                    <Range label="Geser atas–bawah" value={draft.eStampOffsetY ?? -8} min={-50} max={50} onChange={v => set('eStampOffsetY', v)} />
                  </div>
                </>
              )}
            </div>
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
        <Card className="p-5">
          <p className="eyebrow mb-4">Pratinjau tanda tangan</p>
          <div className="mx-auto w-56 text-center">
            <p className="text-[11px] text-zinc-500">{draft.signatureTitle || 'Hormat kami,'}</p>
            <SignatureBlock settings={draft} />
            <div className="border-t border-zinc-900 pt-2">
              <p className="text-xs font-semibold text-zinc-900">{draft.signatureName}</p>
              <p className="text-[10px] text-zinc-500">{draft.signatureRole}</p>
            </div>
          </div>
        </Card>
        <div className="hidden max-h-[640px] overflow-hidden rounded-3xl bg-zinc-200/50 p-4 xl:block">
          <div style={{ zoom: 0.52 }}>
            <InvoiceDocument project={preview} invoice={invoice} settings={draft} />
          </div>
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

const Range: React.FC<{ label: string; value: number; min: number; max: number; suffix?: string; onChange: (v: number) => void }> = ({ label, value, min, max, suffix = 'px', onChange }) => (
  <label className="block">
    <span className="mb-1.5 flex justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
      {label}
      <span className="font-mono normal-case tracking-normal text-zinc-400">
        {value}
        {suffix}
      </span>
    </span>
    <input type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} className="w-full accent-zinc-900" />
  </label>
);
