import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { CalendarCheck, CalendarPlus, Download, ExternalLink, Lock, LockOpen, ReceiptText, RefreshCw, Search, Sparkles, Trash2, Clock3 } from 'lucide-react';
import { MasterAddon, MasterCrewDirectory, MasterCrewRate, MasterPaket, Project, SOPStatus } from '../../types';
import { Drawer } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Badge, Segmented, SplitBar } from '../../components/ui/Card';
import { Field, Input, MoneyInput, NumberInput, Select, Switch, Textarea } from '../../components/ui/Field';
import { useFeedback } from '../../components/ui/Feedback';
import {
  calculateProjectMetrics,
  quotaAddon,
  requiredExtraDevices,
  syncProjectToPackageCurrent
} from '../../utils/calculator';
import { hppLines as linesOf, hppTotal as totalOf, isPremiumPackage, lockRates } from '../../utils/hpp';
import { getCalendarSettings, getPackageDurationHours, openCalendarForDeletion, openGoogleCalendar, downloadSingleIcs, parseProjectEventTimes } from '../../utils/calendarSync';
import { useCalendarSync } from '../../features/calendar/useCalendarSync';
import { formatCurrencyIDR } from '../../utils/formatters';
import { recipeFor } from '../../utils/paketCosting';
import { DEAL_OPTIONS, SOP_STEPS, dealLabel, dealTone, formatDateLong, isProspect, isoToday, nextSopStatus, paymentLabel, paymentTone, sopLabel } from '../../utils/status';
import { CLIENT_SOURCES, POPULAR_WEDDING_ORGANIZERS, TEAM_LEADS } from '../../data/initialData';
import { PRICELIST_2026 } from '../../data/pricelist';

interface ProjectEditorProps {
  open: boolean;
  /** null = new project */
  project: Project | null;
  /** Event date for a new project (YYYY-MM-DD) */
  initialEventDate?: string;
  paketList: MasterPaket[];
  addonList: MasterAddon[];
  crewRates: MasterCrewRate[];
  crewDirectory: MasterCrewDirectory[];
  /** Organizers already used in other projects, offered as suggestions */
  knownOrganizers: string[];
  defaultOverheadAllocation: number;
  canDelete: boolean;
  onClose: () => void;
  onSave: (data: Partial<Project>) => void;
  onDelete: (id: string) => void;
}

type ServiceMode = 'guestbook' | 'rsvp' | 'custom';

const SECTIONS = [
  { id: 'klien', label: 'Klien & acara' },
  { id: 'layanan', label: 'Layanan' },
  { id: 'hari-h', label: 'Hari-H' },
  { id: 'pembayaran', label: 'Pembayaran' },
  { id: 'biaya', label: 'Biaya & laba' },
  { id: 'tim', label: 'Tim & SOP' },
  { id: 'catatan', label: 'Catatan' }
] as const;

const modeOf = (p: Partial<Project>): ServiceMode =>
  p.serviceType === 'RSVP Saja' ? 'rsvp' : p.serviceType === 'Custom / Exclusive VIP' ? 'custom' : 'guestbook';

const yearOf = (d?: string) => {
  const y = d && /^\d{4}-/.test(d) ? Number(d.slice(0, 4)) : NaN;
  return y >= 2000 && y <= 2100 ? y : undefined;
};

export const ProjectEditor: React.FC<ProjectEditorProps> = ({
  open,
  project,
  initialEventDate,
  paketList,
  addonList,
  crewRates,
  crewDirectory,
  knownOrganizers,
  defaultOverheadAllocation,
  canDelete,
  onClose,
  onSave,
  onDelete
}) => {
  const { toast, confirm } = useFeedback();
  const syncStatus = useCalendarSync();
  const autoSync = Boolean(getCalendarSettings().autoSync);
  const syncedEvent = project ? syncStatus?.events?.[project.id] : undefined;
  const [form, setForm] = useState<Partial<Project>>({});
  const [lockOverride, setLockOverride] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('klien');
  const scrollRef = useRef<HTMLDivElement>(null);

  // Tariffs come from Master Data → Add-on (stable ids), falling back to the official price list
  const addonPrice = (id: string, fallback: number) => {
    const a = addonList.find(x => x.id === id);
    return a && a.basePrice > 0 ? a.basePrice : fallback;
  };
  const rates = {
    quotaStandard: addonPrice('a1', PRICELIST_2026.quotaBlockStandard),
    quotaPremium: addonPrice('a2', PRICELIST_2026.quotaBlockPremium),
    rsvpUpgrade: addonPrice('a3', PRICELIST_2026.upgradeRsvp),
    extraDevice: addonPrice('a4', PRICELIST_2026.extraDevicePerUnit),
    otSpv: addonPrice('a5', PRICELIST_2026.overtimeSpvPerHour),
    otOperator: addonPrice('a6', PRICELIST_2026.overtimeOperatorPerHourPerDevice),
    manualCall: addonPrice('a7', PRICELIST_2026.manualCallPerGuest),
    rsvpWa: addonPrice('a10', PRICELIST_2026.rsvpStandaloneWaPerGuest),
    rsvpWeb: addonPrice('a11', PRICELIST_2026.rsvpStandaloneWebPerGuest)
  };

  const calc = calculateProjectMetrics;

  const isNew = !project;
  const dpWasPaid = !isNew && Number(project?.dpAmount || 0) > 0;
  const priceLocked = dpWasPaid && !lockOverride;

  // Initialise only when the editor opens or switches project — live Firestore updates must not wipe unsaved edits
  useEffect(() => {
    if (!open) return;
    setLockOverride(false);
    setActiveSection('klien');
    scrollRef.current?.scrollTo({ top: 0 });
    if (project) {
      setForm({ ...project, ...calc(project) });
      return;
    }
    const standard = paketList.find(p => p.namaPaket === 'Standard') || paketList[0];
    const base: Partial<Project> = {
      client: '',
      clientContact: '',
      dealDate: isoToday(),
      eventDate: initialEventDate || '',
      eventYear: yearOf(initialEventDate),
      startTime: '13:00',
      venue: '',
      weddingOrganizer: '',
      clientSource: CLIENT_SOURCES[0],
      serviceType: 'Paket Digital Guestbook',
      packageName: (standard?.namaPaket as Project['packageName']) || 'Standard',
      baseQuota: standard?.maxQuota || 200,
      basePrice: standard?.harga || PRICELIST_2026.packages.Standard.price,
      guestCount: standard?.maxQuota || 200,
      addonQuotaBlocks: 0,
      addonQuotaPrice: 0,
      upgradeRsvpManagement: false,
      upgradeRsvpPrice: 0,
      extraDeviceQty: 0,
      extraDevicePrice: 0,
      manualCallPraAcaraQty: 0,
      manualCallPraAcaraPrice: 0,
      transportAccommodationPrice: 0,
      addonItem1Price: 0,
      addonItem2Price: 0,
      overtimeSpvHours: 0,
      overtimeSpvPrice: 0,
      overtimeOperatorHours: 0,
      overtimeOperatorPrice: 0,
      manualCallPascaAcaraQty: 0,
      manualCallPascaAcaraPrice: 0,
      addonItem3Price: 0,
      discountType: 'Rp',
      discountValue: 0,
      dealStatus: 'Follow Up',
      dpAmount: 0,
      dpDate: '',
      pelunasan1Amount: 0,
      pelunasan1Date: '',
      pelunasanFinalAmount: 0,
      pelunasanFinalDate: '',
      sopHMin14DataClient: 'Pending',
      sopHMin10BriefingDemo: 'Pending',
      sopHMin7ConfirmDeviceCrew: 'Pending',
      sopHMin1BriefingAkhirCrew: 'Pending',
      sopHariHEksekusi: 'Pending',
      sopHPlus1LaporanTerkirim: 'Pending',
      picTandaSapa: 'Deki',
      picBackend: 'Yoghi',
      picTeknisi: '-',
      picScans: ['-'],
      overheadAllocation: defaultOverheadAllocation,
      syncStatus: 'Synced',
      briefingNotes: '',
      quickNotes: ''
    };
    setForm({ ...base, ...calc(base) });
  }, [open, project?.id]);

  /** Merge a patch, keep derived years in step with dates and recompute every total */
  const update = (patch: Partial<Project>) =>
    setForm(prev => {
      const next = { ...prev, ...patch };
      if (patch.eventDate !== undefined) next.eventYear = yearOf(patch.eventDate) ?? next.eventYear;
      if (patch.dpDate !== undefined) next.dpYear = yearOf(patch.dpDate) ?? next.dpYear;
      if (patch.pelunasan1Date !== undefined) next.pelunasan1Year = yearOf(patch.pelunasan1Date) ?? next.pelunasan1Year;
      if (patch.pelunasanFinalDate !== undefined) next.pelunasanFinalYear = yearOf(patch.pelunasanFinalDate) ?? next.pelunasanFinalYear;
      return { ...next, ...calc(next) };
    });

  const paket = paketList.find(p => p.namaPaket === form.packageName);
  const mode = modeOf(form);
  const isPremium = isPremiumPackage(form.packageName);
  const rsvpOn = Boolean(form.upgradeRsvpManagement) || Number(form.upgradeRsvpPrice) > 0;
  const quotaRate = isPremium || rsvpOn ? rates.quotaPremium : rates.quotaStandard;
  const baseOperators = paket ? Math.max(1, recipeFor(paket).operatorCount) : 1;

  /** Extra-guest blocks follow guest count, package quota and the RSVP rate */
  const withQuota = (patch: Partial<Project>): Partial<Project> => {
    const merged = { ...form, ...patch };
    const quota = quotaAddon(merged, { standard: rates.quotaStandard, premium: rates.quotaPremium });
    return { ...patch, addonQuotaBlocks: quota.blocks, addonQuotaPrice: quota.price };
  };

  const missingDevices = Math.max(0, requiredExtraDevices(form.guestCount || 0, baseOperators) - (form.extraDeviceQty || 0));

  const resizeScans = (devices: number, scans = form.picScans || []) => {
    const target = baseOperators + devices;
    const next = scans.slice(0, target);
    while (next.length < target) next.push('-');
    return next;
  };

  const choosePackage = (pk: MasterPaket) => {
    if (priceLocked) return;
    const premium = pk.namaPaket === 'Premium';
    update(
      withQuota({
        packageName: pk.namaPaket as Project['packageName'],
        serviceType: premium ? 'Digital Guestbook + RSVP' : 'Paket Digital Guestbook',
        basePrice: pk.harga,
        baseQuota: pk.maxQuota,
        upgradeRsvpManagement: premium ? true : form.packageName === 'Premium' ? false : form.upgradeRsvpManagement,
        upgradeRsvpPrice: premium ? 0 : form.packageName === 'Premium' ? 0 : form.upgradeRsvpPrice
      })
    );
  };

  const setMode = (next: ServiceMode) => {
    if (priceLocked || next === mode) return;
    if (next === 'guestbook') {
      const standard = paketList.find(p => p.namaPaket === 'Standard') || paketList[0];
      if (standard) choosePackage(standard);
      return;
    }
    if (next === 'rsvp') {
      const guests = Math.max(PRICELIST_2026.rsvpStandaloneMinGuests, form.guestCount || 0);
      update({
        serviceType: 'RSVP Saja',
        packageName: 'Custom',
        rsvpType: 'WA',
        guestCount: guests,
        baseQuota: guests,
        basePrice: guests * rates.rsvpWa,
        upgradeRsvpManagement: false,
        upgradeRsvpPrice: 0,
        addonQuotaBlocks: 0,
        addonQuotaPrice: 0,
        extraDeviceQty: 0,
        extraDevicePrice: 0
      });
      return;
    }
    update({ serviceType: 'Custom / Exclusive VIP', packageName: 'Custom', addonQuotaBlocks: 0, addonQuotaPrice: 0 });
  };

  const setRsvpStandalone = (patch: { guests?: number; channel?: string }) => {
    const guests = Math.max(PRICELIST_2026.rsvpStandaloneMinGuests, patch.guests ?? form.guestCount ?? 0);
    const channel = patch.channel ?? form.rsvpType ?? 'WA';
    update({ guestCount: patch.guests ?? form.guestCount, baseQuota: guests, rsvpType: channel, basePrice: guests * (channel === 'Website' ? rates.rsvpWeb : rates.rsvpWa) });
  };

  // Sales hint: Standard/Basic plus core add-ons approaching the Premium price
  const premiumPkg = paketList.find(p => p.namaPaket === 'Premium');
  const coreTotal = (form.basePrice || 0) + (form.upgradeRsvpPrice || 0) + (form.addonQuotaPrice || 0);
  const nudge =
    mode === 'guestbook' && premiumPkg && (form.packageName === 'Standard' || form.packageName === 'Basic') && coreTotal >= premiumPkg.harga * 0.88 ? premiumPkg : null;

  const hppLines = useMemo(() => linesOf(form), [form, paketList, crewRates, addonList]);
  const hppTotal = totalOf(form);
  const snapshotLocked = Boolean(form.hppSnapshot?.isLocked);

  const duration = getPackageDurationHours(form.packageName);
  const endTime = useMemo(() => {
    if (!form.eventDate) return null;
    const { endDate } = parseProjectEventTimes(form.eventDate, form.startTime || '13:00', duration);
    return `${String(endDate.getHours()).padStart(2, '0')}:${String(endDate.getMinutes()).padStart(2, '0')}`;
  }, [form.eventDate, form.startTime, duration]);

  const people = useMemo(() => {
    const names = new Set<string>(TEAM_LEADS);
    crewDirectory.filter(c => c.statusAktif !== false).forEach(c => c.nama && names.add(c.nama));
    return Array.from(names);
  }, [crewDirectory]);

  const organizers = useMemo(() => Array.from(new Set([...knownOrganizers, ...POPULAR_WEDDING_ORGANIZERS])).filter(Boolean), [knownOrganizers]);

  // Highlight the section in view
  useEffect(() => {
    const root = scrollRef.current;
    if (!open || !root) return;
    const observer = new IntersectionObserver(
      entries => {
        const visible = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActiveSection(visible.target.id.replace('sec-', ''));
      },
      { root, rootMargin: '-15% 0px -70% 0px' }
    );
    SECTIONS.forEach(s => {
      const el = root.querySelector(`#sec-${s.id}`);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [open, form.serviceType]);

  const jumpTo = (id: string) => {
    const root = scrollRef.current;
    const el = root?.querySelector(`#sec-${id}`) as HTMLElement | null;
    if (root && el) root.scrollTo({ top: el.offsetTop - 64, behavior: 'smooth' });
  };

  const handleSave = () => {
    if (!form.client?.trim()) {
      toast('Nama klien wajib diisi', 'error');
      jumpTo('klien');
      return;
    }
    let data: Partial<Project> = { ...form };
    // A received DP (or a finished event) freezes the cost basis so later master-data changes don't rewrite history
    if ((Number(data.dpAmount || 0) > 0 || data.dealStatus === 'Completed') && !data.hppSnapshot?.isLocked) {
      data.hppSnapshot = lockRates(data, data.picTandaSapa || 'Admin', 'Terkunci otomatis saat DP diterima');
    }
    data = { ...data, ...calc(data), lead: data.picTandaSapa };

    const prevDp = Number(project?.dpAmount || 0);
    const dpNow = Number(data.dpAmount || 0);
    const newDp = prevDp === 0 && dpNow > 0;
    const moved = Boolean(project && (project.eventDate !== data.eventDate || project.startTime !== data.startTime));
    const cal = getCalendarSettings();
    if (!cal.autoSync && cal.connected && data.eventDate && dpNow > 0 && (newDp || moved)) {
      openGoogleCalendar(data as Project, cal);
      toast(newDp ? 'DP tercatat — Google Calendar dibuka untuk menambahkan jadwal' : 'Jadwal berubah — perbarui event di Google Calendar', 'info');
    } else {
      toast(isNew ? 'Project baru tersimpan' : 'Perubahan tersimpan');
    }
    onSave(data);
    onClose();
  };

  const handleDelete = async () => {
    if (!project) return;
    const ok = await confirm({
      title: `Hapus ${project.client}?`,
      message: 'Project akan dihapus dari Firestore untuk semua perangkat. Tindakan ini tidak bisa dibatalkan.',
      confirmLabel: 'Hapus project',
      danger: true
    });
    if (!ok) return;
    onDelete(project.id);
    onClose();
  };

  const unlockPrice = async () => {
    const ok = await confirm({
      title: 'Buka kunci harga?',
      message: 'Harga & paket dikunci karena DP sudah masuk. Buka hanya jika ada amandemen kontrak yang sudah disepakati klien.',
      confirmLabel: 'Buka kunci'
    });
    if (ok) setLockOverride(true);
  };

  const stampNote = () => {
    const now = new Date();
    const stamp = `[${now.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })} ${now.toTimeString().slice(0, 5)}] `;
    update({ quickNotes: form.quickNotes ? `${form.quickNotes}\n${stamp}` : stamp });
  };

  const addonsTotal = (form.subtotalAwal || 0) - (form.basePrice || 0);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="max-w-6xl"
      eyebrow={isNew ? 'Project baru' : `Project · ${form.code || `#${form.no ?? ''}`}`}
      title={form.client?.trim() || (isNew ? 'Klien baru' : 'Tanpa nama')}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={dealTone(form.dealStatus || '')}>{dealLabel(form.dealStatus || '')}</Badge>
          <Badge tone={paymentTone(form.paymentStatus || '')}>{paymentLabel(form.paymentStatus || '')}</Badge>
          {form.eventDate && <span>{formatDateLong(form.eventDate)}</span>}
          {form.venue && <span className="text-zinc-400">· {form.venue}</span>}
        </span>
      }
      headerActions={
        !isNew && (
          <Link
            to={`/invoice/${project!.id}`}
            onClick={onClose}
            className="hidden items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-900 sm:inline-flex"
          >
            <ReceiptText className="h-3.5 w-3.5" /> Invoice
          </Link>
        )
      }
      footer={
        <>
          {!isNew && canDelete && (
            <Button variant="danger" icon={Trash2} onClick={handleDelete}>
              Hapus
            </Button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" onClick={onClose}>
              Batal
            </Button>
            <Button variant="primary" onClick={handleSave}>
              {isNew ? 'Simpan project' : 'Simpan perubahan'}
            </Button>
          </div>
        </>
      }
    >
      <div ref={scrollRef} className="h-full overflow-y-auto">
        {/* Section jump bar */}
        <nav className="sticky top-0 z-20 border-b border-zinc-200/70 bg-canvas/90 px-6 py-2.5 backdrop-blur-md">
          <ul className="flex gap-1 overflow-x-auto">
            {SECTIONS.filter(s => s.id !== 'hari-h' || mode !== 'rsvp').map(s => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => jumpTo(s.id)}
                  className={`relative whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    activeSection === s.id ? 'text-white' : 'text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  {activeSection === s.id && (
                    <motion.span layoutId="editor-section" className="absolute inset-0 -z-10 rounded-full bg-zinc-900" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />
                  )}
                  {s.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="grid gap-6 px-4 py-6 md:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-6">
            {/* KLIEN & ACARA */}
            <Section id="klien" title="Klien" accent="& acara">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Nama klien / pengantin" className="md:col-span-2">
                  {id => <Input id={id} value={form.client || ''} onChange={e => update({ client: e.target.value })} placeholder="mis. Putri & Aldi" autoFocus={isNew} />}
                </Field>
                <Field label="WhatsApp klien">
                  {id => <Input id={id} value={form.clientContact || ''} onChange={e => update({ clientContact: e.target.value })} placeholder="0812…" inputMode="tel" />}
                </Field>
                <Field label="Sumber klien">
                  {id => (
                    <Select id={id} value={form.clientSource || ''} onChange={e => update({ clientSource: e.target.value })}>
                      {CLIENT_SOURCES.map(s => (
                        <option key={s}>{s}</option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Tanggal acara" hint={endTime ? `Selesai ± ${endTime} WIB · ${duration} jam` : undefined}>
                  {id => <Input id={id} type="date" value={form.eventDate || ''} onChange={e => update({ eventDate: e.target.value })} />}
                </Field>
                <Field label="Jam mulai">
                  {id => <Input id={id} type="time" value={form.startTime || ''} onChange={e => update({ startTime: e.target.value })} />}
                </Field>
                <Field label="Venue">
                  {id => <Input id={id} value={form.venue || ''} onChange={e => update({ venue: e.target.value })} placeholder="mis. JW Marriott Surabaya" />}
                </Field>
                <Field label="Wedding organizer">
                  {id => (
                    <>
                      <Input id={id} list="wo-options" value={form.weddingOrganizer || ''} onChange={e => update({ weddingOrganizer: e.target.value })} placeholder="Tanpa WO" />
                      <datalist id="wo-options">
                        {organizers.map(o => (
                          <option key={o} value={o} />
                        ))}
                      </datalist>
                    </>
                  )}
                </Field>
                <Field label="Tanggal deal">
                  {id => <Input id={id} type="date" value={form.dealDate || ''} onChange={e => update({ dealDate: e.target.value })} />}
                </Field>
                <Field label="Status">
                  {id => (
                    <Select id={id} value={form.dealStatus} onChange={e => update({ dealStatus: e.target.value as Project['dealStatus'] })}>
                      {DEAL_OPTIONS.map(o => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
            </Section>

            {/* LAYANAN */}
            <Section
              id="layanan"
              title="Layanan"
              accent="& paket"
              aside={
                priceLocked ? (
                  <Button size="sm" icon={LockOpen} onClick={unlockPrice}>
                    Amandemen
                  </Button>
                ) : lockOverride ? (
                  <Button size="sm" icon={Lock} onClick={() => setLockOverride(false)}>
                    Kunci lagi
                  </Button>
                ) : null
              }
            >
              {priceLocked && (
                <Notice icon={Lock}>Harga & paket terkunci karena DP sudah masuk ({formatCurrencyIDR(project?.dpAmount)}). Perubahan master data tidak mengubah kontrak ini.</Notice>
              )}
              {lockOverride && <Notice icon={LockOpen} tone="warning">Mode amandemen aktif — pastikan perubahan harga sudah disetujui klien.</Notice>}

              <div className="mb-5">
                <Segmented<ServiceMode>
                  layoutId="editor-mode"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: 'guestbook', label: 'Digital guestbook' },
                    { value: 'rsvp', label: 'RSVP mandiri' },
                    { value: 'custom', label: 'Custom' }
                  ]}
                />
              </div>

              {mode === 'guestbook' && (
                <div className="space-y-5">
                  <div className="grid gap-3 sm:grid-cols-3">
                    {paketList.map(pk => {
                      const active = form.packageName === pk.namaPaket;
                      return (
                        <button
                          key={pk.id}
                          type="button"
                          disabled={priceLocked && !active}
                          onClick={() => choosePackage(pk)}
                          className={`rounded-2xl border p-4 text-left transition-all disabled:opacity-40 ${
                            active ? 'border-zinc-900 bg-zinc-900 text-white shadow-lg shadow-zinc-900/15' : 'border-zinc-200 bg-white hover:border-zinc-400'
                          }`}
                        >
                          <p className={`text-[10px] font-bold uppercase tracking-[0.15em] ${active ? 'text-white/50' : 'text-zinc-400'}`}>
                            {pk.maxQuota} pax · {pk.durationHours || 3} jam
                          </p>
                          <p className="mt-1.5 font-serif text-xl">{pk.namaPaket}</p>
                          <p className={`mt-1 font-mono text-xs ${active ? 'text-white/80' : 'text-zinc-600'}`}>{formatCurrencyIDR(pk.harga)}</p>
                        </button>
                      );
                    })}
                  </div>

                  {nudge && !priceLocked && (
                    <Notice icon={Sparkles} tone="warning" action={<Button size="sm" onClick={() => choosePackage(nudge)}>Ubah ke {nudge.namaPaket}</Button>}>
                      Paket + add-on sudah {formatCurrencyIDR(coreTotal)}, {coreTotal >= nudge.harga ? 'melebihi' : 'hampir sama dengan'} {nudge.namaPaket} ({formatCurrencyIDR(nudge.harga)}) yang
                      sudah termasuk {nudge.maxQuota} tamu, {nudge.durationHours} jam & RSVP.
                    </Notice>
                  )}

                  <div className="grid gap-4 md:grid-cols-3">
                    <Field label="Jumlah tamu" hint={`Kuota paket ${form.baseQuota || 0} tamu`}>
                      {id => <NumberInput id={id} value={form.guestCount} step={10} onValueChange={v => update(withQuota({ guestCount: v }))} suffix="tamu" />}
                    </Field>
                    <Field
                      label="Tambahan kuota"
                      hint={(form.addonQuotaBlocks || 0) > 0 ? `${form.addonQuotaBlocks} × ${formatCurrencyIDR(quotaRate)} per 50 tamu` : 'Masih dalam kuota paket'}
                    >
                      {id => (
                        <NumberInput
                          id={id}
                          value={form.addonQuotaBlocks}
                          onValueChange={v => update({ addonQuotaBlocks: v, addonQuotaPrice: v * quotaRate })}
                          suffix="blok"
                        />
                      )}
                    </Field>
                    <Field label="Harga paket">
                      {id => <MoneyInput id={id} value={form.basePrice} onValueChange={v => update({ basePrice: v })} disabled={priceLocked} />}
                    </Field>
                  </div>

                  {!isPremium && (
                    <Switch
                      checked={rsvpOn}
                      onChange={on => update(withQuota({ upgradeRsvpManagement: on, upgradeRsvpPrice: on ? rates.rsvpUpgrade : 0 }))}
                      label={`Upgrade RSVP management · ${formatCurrencyIDR(rates.rsvpUpgrade)}`}
                      description="Kuota RSVP dihitung untuk seluruh tamu dengan tarif Premium"
                    />
                  )}

                  {(isPremium || rsvpOn) && (
                    <Field label="Jalur RSVP" hint="Menentukan perkiraan biaya pesan WhatsApp di HPP; harga ke klien tidak berubah">
                      {id => (
                        <Select id={id} value={form.rsvpType === 'WA' ? 'WA' : 'Website'} onChange={e => update({ rsvpType: e.target.value })}>
                          <option value="Website">Tamu mengisi di website</option>
                          <option value="WA">Tamu menjawab di WhatsApp (pesan lebih banyak)</option>
                        </Select>
                      )}
                    </Field>
                  )}

                  <div className="grid gap-4 md:grid-cols-3">
                    <Field
                      label="Extra device set"
                      hint={
                        missingDevices > 0
                          ? `Wajib tambah ${missingDevices} set lagi: 1 device maks ${PRICELIST_2026.maxGuestsPerDevice} tamu`
                          : `${formatCurrencyIDR(rates.extraDevice)} / set (PC + printer + operator)`
                      }
                    >
                      {id => (
                        <NumberInput
                          id={id}
                          value={form.extraDeviceQty}
                          onValueChange={v => update({ extraDeviceQty: v, extraDevicePrice: v * rates.extraDevice, picScans: resizeScans(v) })}
                          suffix="set"
                        />
                      )}
                    </Field>
                    <Field label="Manual call" hint={`${formatCurrencyIDR(rates.manualCall)} per tamu`}>
                      {id => (
                        <NumberInput
                          id={id}
                          value={form.manualCallPraAcaraQty}
                          onValueChange={v => update({ manualCallPraAcaraQty: v, manualCallPraAcaraPrice: v * rates.manualCall })}
                          suffix="tamu"
                        />
                      )}
                    </Field>
                    <Field label="Transport luar kota">
                      {id => <MoneyInput id={id} value={form.transportAccommodationPrice} onValueChange={v => update({ transportAccommodationPrice: v })} />}
                    </Field>
                  </div>
                </div>
              )}

              {mode === 'rsvp' && (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-3">
                    <Field label="Kanal RSVP">
                      {id => (
                        <Select id={id} value={form.rsvpType === 'Website' ? 'Website' : 'WA'} onChange={e => setRsvpStandalone({ channel: e.target.value })} disabled={priceLocked}>
                          <option value="WA">WhatsApp · {formatCurrencyIDR(rates.rsvpWa)}/tamu</option>
                          <option value="Website">Website · {formatCurrencyIDR(rates.rsvpWeb)}/tamu</option>
                        </Select>
                      )}
                    </Field>
                    <Field label="Jumlah tamu" hint={`Minimal ${PRICELIST_2026.rsvpStandaloneMinGuests} tamu · aktif 30 hari`}>
                      {id => <NumberInput id={id} value={form.guestCount} onValueChange={v => setRsvpStandalone({ guests: v })} suffix="tamu" disabled={priceLocked} />}
                    </Field>
                    <Field label="Harga layanan">
                      {id => <MoneyInput id={id} value={form.basePrice} onValueChange={v => update({ basePrice: v })} disabled={priceLocked} />}
                    </Field>
                  </div>
                  <p className="text-xs text-zinc-400">Termasuk 3× broadcast (undangan + 2 reminder), follow-up via WhatsApp call, dan akses live report.</p>
                </div>
              )}

              {mode === 'custom' && (
                <div className="grid gap-4 md:grid-cols-3">
                  <Field label="Nama paket">
                    {id => (
                      <Select id={id} value={form.packageName} onChange={e => update({ packageName: e.target.value as Project['packageName'] })} disabled={priceLocked}>
                        <option value="Custom">Custom</option>
                        <option value="Exclusive">Exclusive</option>
                        <option value="VIP Platinum">VIP Platinum</option>
                      </Select>
                    )}
                  </Field>
                  <Field label="Jumlah tamu">
                    {id => <NumberInput id={id} value={form.guestCount} onValueChange={v => update({ guestCount: v, baseQuota: v })} suffix="tamu" />}
                  </Field>
                  <Field label="Harga kesepakatan">
                    {id => <MoneyInput id={id} value={form.basePrice} onValueChange={v => update({ basePrice: v })} disabled={priceLocked} />}
                  </Field>
                </div>
              )}

              <div className="mt-6 space-y-3 border-t border-zinc-100 pt-5">
                <p className="eyebrow">Item tambahan</p>
                {(
                  [
                    ['addonItem1Desc', 'addonItem1Price'],
                    ['addonItem2Desc', 'addonItem2Price']
                  ] as const
                ).map(([descKey, priceKey], i) => (
                  <div key={descKey} className="grid gap-3 sm:grid-cols-[1fr_200px]">
                    <Input value={(form[descKey] as string) || ''} onChange={e => update({ [descKey]: e.target.value } as Partial<Project>)} placeholder={i === 0 ? 'mis. Custom stand device' : 'Item lain (opsional)'} aria-label={`Deskripsi item ${i + 1}`} />
                    <MoneyInput value={form[priceKey] as number} onValueChange={v => update({ [priceKey]: v } as Partial<Project>)} aria-label={`Harga item ${i + 1}`} />
                  </div>
                ))}
              </div>
            </Section>

            {/* HARI-H */}
            {mode !== 'rsvp' && (
              <Section id="hari-h" title="Tagihan" accent="hari-H" description="Diisi setelah acara — lembur, manual call tambahan, dan item lain di lokasi.">
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Lembur SPV" hint={`${formatCurrencyIDR(rates.otSpv)} per jam → ${formatCurrencyIDR(form.overtimeSpvPrice)}`}>
                    {id => (
                      <NumberInput id={id} value={form.overtimeSpvHours} onValueChange={v => update({ overtimeSpvHours: v, overtimeSpvPrice: v * rates.otSpv })} suffix="jam" />
                    )}
                  </Field>
                  <Field label="Lembur operator" hint={`${formatCurrencyIDR(rates.otOperator)} per jam per device → ${formatCurrencyIDR(form.overtimeOperatorPrice)}`}>
                    {id => (
                      <NumberInput
                        id={id}
                        value={form.overtimeOperatorHours}
                        onValueChange={v => update({ overtimeOperatorHours: v, overtimeOperatorPrice: v * rates.otOperator })}
                        suffix="jam × device"
                      />
                    )}
                  </Field>
                  <Field label="Manual call tambahan" hint={`${formatCurrencyIDR(rates.manualCall)} per tamu`}>
                    {id => (
                      <NumberInput
                        id={id}
                        value={form.manualCallPascaAcaraQty}
                        onValueChange={v => update({ manualCallPascaAcaraQty: v, manualCallPascaAcaraPrice: v * rates.manualCall })}
                        suffix="tamu"
                      />
                    )}
                  </Field>
                  <div className="grid grid-cols-[1fr_160px] items-end gap-3">
                    <Field label="Item lain di lokasi">{id => <Input id={id} value={form.addonItem3Desc || ''} onChange={e => update({ addonItem3Desc: e.target.value })} placeholder="mis. cetak QR tambahan" />}</Field>
                    <MoneyInput value={form.addonItem3Price} onValueChange={v => update({ addonItem3Price: v })} aria-label="Harga item lain" />
                  </div>
                </div>
              </Section>
            )}

            {/* PEMBAYARAN */}
            <Section id="pembayaran" title="Pembayaran" accent="& diskon">
              <div className="grid gap-4 md:grid-cols-[auto_1fr] md:items-end">
                <Field label="Diskon">
                  {() => (
                    <Segmented<'Rp' | '%'>
                      layoutId="editor-discount"
                      size="sm"
                      value={form.discountType === '%' ? '%' : 'Rp'}
                      onChange={v => update({ discountType: v, discountValue: 0 })}
                      options={[
                        { value: 'Rp', label: 'Rupiah' },
                        { value: '%', label: 'Persen' }
                      ]}
                    />
                  )}
                </Field>
                {form.discountType === '%' ? (
                  <NumberInput value={form.discountValue} onValueChange={v => update({ discountValue: Math.min(100, v) })} suffix="%" aria-label="Diskon persen" />
                ) : (
                  <MoneyInput value={form.discountValue} onValueChange={v => update({ discountValue: v })} aria-label="Diskon rupiah" />
                )}
              </div>

              <div className="mt-6 divide-y divide-zinc-100 rounded-2xl border border-zinc-200">
                <PaymentRow
                  label="DP"
                  amount={form.dpAmount}
                  date={form.dpDate}
                  onAmount={v => update({ dpAmount: v, ...(v > 0 && isProspect(form as Project) ? { dealStatus: 'Deal (Kontrak+DP)' as const } : {}), ...(v > 0 && !form.dpDate ? { dpDate: isoToday() } : {}) })}
                  onDate={d => update({ dpDate: d })}
                />
                <PaymentRow
                  label="Pelunasan 1"
                  hint="Sebelum acara"
                  amount={form.pelunasan1Amount}
                  date={form.pelunasan1Date}
                  onAmount={v => update({ pelunasan1Amount: v })}
                  onDate={d => update({ pelunasan1Date: d })}
                  onFill={() => update({ pelunasan1Amount: Math.max(0, (form.totalAwal || 0) - (form.dpAmount || 0)) })}
                />
                <PaymentRow
                  label="Pelunasan akhir"
                  hint="Termasuk tagihan hari-H"
                  amount={form.pelunasanFinalAmount}
                  date={form.pelunasanFinalDate}
                  onAmount={v => update({ pelunasanFinalAmount: v })}
                  onDate={d => update({ pelunasanFinalDate: d })}
                  onFill={() =>
                    update({ pelunasanFinalAmount: Math.max(0, (form.totalFinal || 0) - (form.dpAmount || 0) - (form.pelunasan1Amount || 0)) })
                  }
                />
              </div>
              {(form.dpYear || 0) > 0 && (form.eventYear || 0) > (form.dpYear || 0) && (form.dpAmount || 0) > 0 && (
                <p className="mt-3 text-xs text-zinc-500">
                  DP masuk {form.dpYear}, acara {form.eventYear} — simpan di rekening escrow, jangan dihitung sebagai laba {form.dpYear}.
                </p>
              )}
            </Section>

            {/* BIAYA & LABA */}
            <Section
              id="biaya"
              title="Biaya"
              accent="& laba"
              aside={
                <Badge tone={snapshotLocked ? 'dark' : 'outline'}>
                  {snapshotLocked ? `Tarif terkunci ${form.hppSnapshot?.lockedAt ? new Date(form.hppSnapshot.lockedAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : ''}` : 'HPP mengikuti master'}
                </Badge>
              }
            >
              <ul className="divide-y divide-zinc-100">
                {hppLines.map(l => (
                  <li key={l.label} className="flex items-center justify-between gap-4 py-2 text-sm">
                    <span className="text-zinc-600">{l.label}</span>
                    <span className="font-mono text-xs text-zinc-900">{formatCurrencyIDR(l.amount)}</span>
                  </li>
                ))}
                <li className="flex items-center justify-between py-2.5 text-sm font-semibold text-zinc-900">
                  <span>Total HPP {form.isManualHPP && <span className="font-normal text-zinc-400">(manual)</span>}</span>
                  <span className="font-mono text-xs">{formatCurrencyIDR(hppTotal)}</span>
                </li>
              </ul>
              <div className="mt-4 flex flex-wrap gap-2">
                {snapshotLocked ? (
                  <Button size="sm" icon={LockOpen} onClick={() => update({ hppSnapshot: form.hppSnapshot && { ...form.hppSnapshot, isLocked: false } })}>
                    Buka kunci tarif
                  </Button>
                ) : (
                  <Button size="sm" icon={Lock} onClick={() => update({ hppSnapshot: lockRates(form, form.picTandaSapa || 'Admin', 'Dikunci manual'), isManualHPP: false })}>
                    Kunci tarif sekarang
                  </Button>
                )}
                <Button
                  size="sm"
                  icon={RefreshCw}
                  onClick={async () => {
                    const ok = await confirm({ title: 'Sinkronkan ke paket terkini?', message: priceLocked
                        ? 'Tarif biaya dan overhead disesuaikan dengan Master Data saat ini, lalu dikunci. Harga ke klien tidak berubah karena DP sudah masuk.'
                        : 'Harga paket, kuota dan HPP disesuaikan dengan Master Paket saat ini, lalu dikunci.' });
                    if (ok) setForm(f => syncProjectToPackageCurrent(f as Project, priceLocked));
                  }}
                >
                  Sinkronkan ke master
                </Button>
              </div>
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <Field label="Overhead per event" hint="Default dari biaya rutin ÷ target event">
                  {id => <MoneyInput id={id} value={form.overheadAllocation} onValueChange={v => update({ overheadAllocation: v })} />}
                </Field>
                <div>
                  <div className="mb-1.5 flex h-[18px] items-center">
                    <Switch checked={Boolean(form.isManualHPP)} onChange={on => update({ isManualHPP: on, totalProductionCost: on ? hppTotal : form.totalProductionCost })} label="HPP manual" />
                  </div>
                  <MoneyInput value={form.isManualHPP ? form.totalProductionCost : hppTotal} onValueChange={v => update({ totalProductionCost: v })} disabled={!form.isManualHPP} aria-label="Total HPP" />
                </div>
              </div>
            </Section>

            {/* TIM & SOP */}
            <Section id="tim" title="Tim" accent="& SOP">
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="SPV / PIC lapangan">
                  {id => (
                    <Select id={id} value={form.picTandaSapa || ''} onChange={e => update({ picTandaSapa: e.target.value })}>
                      {people.map(p => (
                        <option key={p}>{p}</option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Backend · data & QR">
                  {id => (
                    <Select id={id} value={form.picBackend || ''} onChange={e => update({ picBackend: e.target.value })}>
                      {people.map(p => (
                        <option key={p}>{p}</option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Teknisi" hint="Opsional, menambah HPP">
                  {id => (
                    <Select id={id} value={form.picTeknisi || '-'} onChange={e => update({ picTeknisi: e.target.value })}>
                      <option value="-">Tanpa teknisi</option>
                      {people.map(p => (
                        <option key={p}>{p}</option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>

              {mode !== 'rsvp' && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {resizeScans(form.extraDeviceQty || 0).map((name, i) => (
                    <Field key={i} label={`Operator device ${i + 1}`}>
                      {id => (
                        <Select
                          id={id}
                          value={name}
                          onChange={e => {
                            const scans = resizeScans(form.extraDeviceQty || 0);
                            scans[i] = e.target.value;
                            update({ picScans: scans });
                          }}
                        >
                          <option value="-">Belum ditentukan</option>
                          {people.map(p => (
                            <option key={p}>{p}</option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  ))}
                </div>
              )}

              <div className="mt-6">
                <p className="eyebrow mb-3">Checklist SOP · klik untuk ubah status</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {SOP_STEPS.map(step => {
                    const status = (form[step.key] as SOPStatus) || 'Pending';
                    return (
                      <button
                        key={step.key}
                        type="button"
                        onClick={() => update({ [step.key]: nextSopStatus(status) } as Partial<Project>)}
                        className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          status === 'Done' ? 'border-zinc-900 bg-zinc-900 text-white' : status === 'On Progress' ? 'border-zinc-400 bg-white' : 'border-zinc-200 bg-white hover:border-zinc-300'
                        }`}
                      >
                        <span className={`font-mono text-[10px] font-semibold ${status === 'Done' ? 'text-white/60' : 'text-zinc-400'}`}>{step.short}</span>
                        <span className="min-w-0 flex-1 truncate text-xs">{step.label}</span>
                        <span className={`text-[10px] ${status === 'Done' ? 'text-white/70' : status === 'On Progress' ? 'text-zinc-900' : 'text-zinc-400'}`}>{sopLabel(status)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </Section>

            {/* CATATAN */}
            <Section id="catatan" title="Catatan">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Briefing untuk kru & WO">
                  {id => <Textarea id={id} rows={5} value={form.briefingNotes || ''} onChange={e => update({ briefingNotes: e.target.value })} placeholder="Rundown, titik registrasi, kontak PIC WO…" />}
                </Field>
                <Field
                  label="Catatan internal"
                  aside={
                    <button type="button" onClick={stampNote} className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-900">
                      <Clock3 className="h-3 w-3" /> cap waktu
                    </button>
                  }
                >
                  {id => <Textarea id={id} rows={5} value={form.quickNotes || ''} onChange={e => update({ quickNotes: e.target.value })} placeholder="Permintaan klien, follow-up, hal yang perlu diingat…" />}
                </Field>
              </div>
            </Section>
          </div>

          {/* SUMMARY */}
          <aside className="lg:sticky lg:top-16 lg:self-start">
            <div className="overflow-hidden rounded-2xl bg-ink text-white">
              <div className="p-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">Total tagihan</p>
                <p className="mt-2 font-serif text-3xl">{formatCurrencyIDR(form.totalFinal)}</p>
                <dl className="mt-4 space-y-1.5 text-xs">
                  <SummaryRow label={`Paket ${form.packageName || ''}`} value={form.basePrice} />
                  {addonsTotal > 0 && <SummaryRow label="Add-on" value={addonsTotal} />}
                  {(form.discountAmount || 0) > 0 && <SummaryRow label="Diskon" value={-(form.discountAmount || 0)} />}
                  {(form.biayaTambahanPascaAcara || 0) > 0 && <SummaryRow label="Tagihan hari-H" value={form.biayaTambahanPascaAcara} />}
                </dl>
              </div>
              <div className="space-y-1.5 border-t border-white/10 p-5 text-xs">
                <SummaryRow label="Sudah diterima" value={form.totalTerbayar} />
                <div className="flex items-center justify-between pt-1">
                  <span className="text-white/60">Sisa tagihan</span>
                  <span className={`font-mono text-sm ${(form.sisaTagihanTotal || 0) > 0 ? 'text-white' : 'text-emerald-300'}`}>
                    {(form.sisaTagihanTotal || 0) > 0 ? formatCurrencyIDR(form.sisaTagihanTotal) : 'Lunas'}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-zinc-200/80 bg-white p-5">
              <p className="eyebrow">Proyeksi laba</p>
              <p className={`mt-2 font-serif text-2xl ${(form.netProfit || 0) < 0 ? 'text-rose-600' : 'text-zinc-900'}`}>{formatCurrencyIDR(form.netProfit)}</p>
              <p className="text-xs text-zinc-400">Margin {(form.profitMarginPct || 0).toFixed(1)}% setelah HPP & overhead</p>
              <div className="mt-4">
                <SplitBar
                  total={form.totalFinal || 0}
                  parts={[
                    { label: 'HPP', value: hppTotal, className: 'bg-zinc-900' },
                    { label: 'Overhead', value: form.overheadAllocation || 0, className: 'bg-zinc-400' },
                    { label: 'Laba', value: Math.max(0, form.netProfit || 0), className: 'bg-emerald-500' }
                  ]}
                />
                <div className="mt-2 flex justify-between text-[10px] text-zinc-400">
                  <span>HPP {formatCurrencyIDR(hppTotal)}</span>
                  <span>Overhead {formatCurrencyIDR(form.overheadAllocation)}</span>
                </div>
              </div>
            </div>

            {form.eventDate && (
              <div className="mt-4 rounded-2xl border border-zinc-200/80 bg-white p-2">
                {!autoSync ? (
                  <SideAction icon={CalendarPlus} onClick={() => openGoogleCalendar(form as Project, getCalendarSettings())}>
                    Tambah ke Google Calendar
                  </SideAction>
                ) : syncedEvent ? (
                  <SideAction icon={ExternalLink} onClick={() => window.open(syncedEvent.link, '_blank', 'noopener,noreferrer')}>
                    Buka event di kalender tim
                  </SideAction>
                ) : (
                  <p className="flex items-start gap-3 px-3 py-2.5 text-xs leading-relaxed text-zinc-500">
                    <CalendarCheck className="mt-px h-4 w-4 shrink-0 text-zinc-400" />
                    Masuk kalender tim otomatis ±1 menit setelah disimpan, bila sudah deal atau DP
                  </p>
                )}
                <SideAction icon={Download} onClick={() => downloadSingleIcs(form as Project)}>
                  Unduh file kalender (.ics)
                </SideAction>
                {!isNew && !autoSync && (
                  <SideAction icon={Search} onClick={() => openCalendarForDeletion(form as Project)}>
                    Cari event di kalender tim
                  </SideAction>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>
    </Drawer>
  );
};

const Section: React.FC<{ id: string; title: string; accent?: string; description?: string; aside?: React.ReactNode; children: React.ReactNode }> = ({
  id,
  title,
  accent,
  description,
  aside,
  children
}) => (
  <section id={`sec-${id}`} className="scroll-mt-16 rounded-2xl border border-zinc-200/80 bg-white p-5 md:p-6">
    <div className="mb-5 flex items-start justify-between gap-3">
      <div>
        <h3 className="font-serif text-xl font-normal text-zinc-900">
          {title}
          {accent && <span className="italic text-zinc-400"> {accent}</span>}
        </h3>
        {description && <p className="mt-1 text-xs text-zinc-400">{description}</p>}
      </div>
      {aside}
    </div>
    {children}
  </section>
);

const Notice: React.FC<{ icon: React.ElementType; tone?: 'neutral' | 'warning'; action?: React.ReactNode; children: React.ReactNode }> = ({ icon: Icon, tone = 'neutral', action, children }) => (
  <div
    className={`mb-5 flex flex-col gap-3 rounded-xl px-4 py-3 text-xs leading-relaxed sm:flex-row sm:items-center ${
      tone === 'warning' ? 'bg-amber-50 text-amber-900' : 'bg-zinc-50 text-zinc-600'
    }`}
  >
    <Icon className="h-4 w-4 shrink-0" />
    <span className="flex-1">{children}</span>
    {action}
  </div>
);

const PaymentRow: React.FC<{
  label: string;
  hint?: string;
  amount?: number;
  date?: string;
  onAmount: (v: number) => void;
  onDate: (d: string) => void;
  onFill?: () => void;
}> = ({ label, hint, amount, date, onAmount, onDate, onFill }) => (
  <div className="grid items-center gap-3 p-4 sm:grid-cols-[140px_1fr_170px]">
    <div>
      <p className="text-sm font-medium text-zinc-800">{label}</p>
      {onFill ? (
        <button type="button" onClick={onFill} className="text-[11px] text-zinc-400 underline-offset-2 hover:text-zinc-900 hover:underline">
          isi sisa tagihan
        </button>
      ) : (
        hint && <p className="text-[11px] text-zinc-400">{hint}</p>
      )}
    </div>
    <MoneyInput value={amount} onValueChange={onAmount} aria-label={`Nominal ${label}`} />
    <Input type="date" value={date || ''} onChange={e => onDate(e.target.value)} aria-label={`Tanggal ${label}`} />
  </div>
);

const SummaryRow: React.FC<{ label: string; value?: number }> = ({ label, value = 0 }) => (
  <div className="flex items-center justify-between gap-3">
    <dt className="truncate text-white/60">{label}</dt>
    <dd className="font-mono text-white/90">{value < 0 ? `− ${formatCurrencyIDR(-value)}` : formatCurrencyIDR(value)}</dd>
  </div>
);

const SideAction: React.FC<{ icon: React.ElementType; onClick: () => void; children: React.ReactNode }> = ({ icon: Icon, onClick, children }) => (
  <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900">
    <Icon className="h-4 w-4 text-zinc-400" />
    {children}
  </button>
);
