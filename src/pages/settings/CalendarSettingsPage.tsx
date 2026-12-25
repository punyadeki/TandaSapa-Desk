import React, { useEffect, useState } from 'react';
import { Download, ExternalLink } from 'lucide-react';
import { CalendarSettings, CalendarSyncStatus, Project } from '../../types';
import { Badge, BadgeTone, Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Field, Input, NumberInput, Switch } from '../../components/ui/Field';
import { useFeedback } from '../../components/ui/Feedback';
import { downloadAllIcs, parseCalendarId } from '../../utils/calendarSync';
import { isSyncScriptAlive, useCalendarSync } from '../../features/calendar/useCalendarSync';
import { isCancelled, isProspect } from '../../utils/status';

interface CalendarSettingsPageProps {
  settings: CalendarSettings;
  projects: Project[];
  onSave: (settings: CalendarSettings) => void;
}

export const CalendarSettingsPage: React.FC<CalendarSettingsPageProps> = ({ settings, projects, onSave }) => {
  const { toast } = useFeedback();
  const [draft, setDraft] = useState(settings);
  useEffect(() => setDraft(settings), [settings]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);
  const set = <K extends keyof CalendarSettings>(key: K, value: CalendarSettings[K]) => setDraft(d => ({ ...d, [key]: value }));
  const deals = projects.filter(p => p.eventDate && !isCancelled(p) && !isProspect(p));
  const syncStatus = useCalendarSync();
  const [tone, statusLabel] = syncBadge(syncStatus, Boolean(settings.autoSync));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Sinkron"
          accent="otomatis"
          description="Script Apps Script di akun pengelola menyamakan kalender tim dengan tracker tiap menit: event dibuat, diubah, dan dihapus sendiri."
          actions={<Badge tone={tone} dot>{statusLabel}</Badge>}
        />
        <div className="space-y-4 p-5 md:p-6">
          <Switch
            checked={Boolean(draft.autoSync)}
            onChange={on => set('autoSync', on)}
            label="Sinkron otomatis ke kalender tim"
            description="Project deal (atau prospek yang sudah DP) masuk kalender; batal atau dihapus ikut terhapus"
          />
          {syncStatus?.lastCheckAt ? (
            <dl className="grid gap-3 text-xs text-zinc-500 sm:grid-cols-3">
              <div>
                <dt className="eyebrow mb-1">Terakhir sinkron</dt>
                <dd className="text-zinc-800">{syncStatus.lastRunAt ? timeAgo(syncStatus.lastRunAt) : '—'}</dd>
              </div>
              <div>
                <dt className="eyebrow mb-1">Event dikelola</dt>
                <dd className="text-zinc-800">{Object.keys(syncStatus.events || {}).length}</dd>
              </div>
              <div>
                <dt className="eyebrow mb-1">Hasil</dt>
                <dd className={`break-words [overflow-wrap:anywhere] ${syncStatus.state === 'error' ? 'text-red-600' : 'text-zinc-800'}`}>{syncStatus.message || '—'}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-xs leading-relaxed text-zinc-500">
              Script belum terpasang. Ikuti <span className="font-mono text-zinc-700">apps-script/kalender/PANDUAN.md</span> dengan akun{' '}
              {settings.accountEmail}, lalu nyalakan sinkron di sini.
            </p>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Kalender"
          accent="tim"
          description={draft.autoSync ? 'Kalender yang diisi oleh sinkron otomatis.' : 'Event dibuka di kalender ini saat DP tercatat atau jadwal berubah.'}
        />
        <div className="grid gap-4 p-5 md:grid-cols-2 md:p-6">
          <Field label="ID kalender" className="md:col-span-2" hint="Google Calendar → Setelan kalender → Integrasikan kalender → ID kalender. Alamat iCal juga bisa ditempel di sini.">
            {id => <Input id={id} value={draft.calendarId} onChange={e => set('calendarId', parseCalendarId(e.target.value))} className="font-mono text-xs" />}
          </Field>
          <Field label="Akun Google pengelola">{id => <Input id={id} type="email" value={draft.accountEmail} onChange={e => set('accountEmail', e.target.value)} />}</Field>
          <Field label="Awalan judul event" hint="mis. [Tandasapa] Putri & Aldi">{id => <Input id={id} value={draft.eventPrefix} onChange={e => set('eventPrefix', e.target.value)} />}</Field>
          <Field label="Durasi default" hint="Dipakai bila paket tidak punya durasi">
            {id => <NumberInput id={id} value={draft.defaultDurationHours} onValueChange={v => set('defaultDurationHours', Math.max(1, v))} suffix="jam" />}
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader title="Isi" accent="deskripsi event" />
        <div className="grid gap-4 p-5 md:grid-cols-2 md:p-6">
          {!draft.autoSync && (
            <Switch checked={draft.connected} onChange={on => set('connected', on)} label="Buka Google Calendar otomatis" description="Saat DP pertama tercatat atau tanggal/jam acara diubah" />
          )}
          <Switch checked={draft.enableAlarms} onChange={on => set('enableAlarms', on)} label="Pengingat acara" description="H-1 dan 2 jam sebelum acara, di event sinkron & file .ics" />
          <Switch checked={draft.includeContact} onChange={on => set('includeContact', on)} label="Sertakan kontak klien" />
          <Switch checked={draft.includeCrew} onChange={on => set('includeCrew', on)} label="Sertakan nama kru" />
          <Switch checked={draft.includeInvoiceDesc} onChange={on => set('includeInvoiceDesc', on)} label="Sertakan ringkasan tagihan" description="Total, DP & sisa — hanya untuk kalender internal" />
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button icon={ExternalLink} onClick={() => window.open(`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(draft.calendarId)}`, '_blank', 'noopener,noreferrer')}>
            Buka kalender
          </Button>
          <Button icon={Download} disabled={!deals.length} onClick={() => downloadAllIcs(deals)}>
            Ekspor {deals.length} event (.ics)
          </Button>
        </div>
        <div className="flex items-center gap-2">
          {dirty && <span className="text-xs text-amber-700">Perubahan belum disimpan</span>}
          {dirty && (
            <Button variant="ghost" onClick={() => setDraft(settings)}>
              Batalkan
            </Button>
          )}
          <Button
            variant="primary"
            disabled={!dirty}
            onClick={() => {
              onSave({ ...draft, embedUrl: undefined, embedCode: undefined });
              toast('Pengaturan kalender tersimpan');
            }}
          >
            Simpan
          </Button>
        </div>
      </div>
    </div>
  );
};

function syncBadge(status: CalendarSyncStatus | null, enabled: boolean): [BadgeTone, string] {
  if (!status?.lastCheckAt) return ['neutral', 'Script belum terpasang'];
  if (!isSyncScriptAlive(status)) return ['warning', 'Script tidak berjalan'];
  if (status.state === 'error') return ['negative', 'Error'];
  if (!enabled || status.state === 'paused') return ['neutral', 'Script aktif · sinkron mati'];
  return ['positive', 'Aktif'];
}

function timeAgo(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'baru saja';
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}
