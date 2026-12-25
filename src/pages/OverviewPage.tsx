import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowUpRight, MapPin, Users, Wallet, HandCoins, ShieldCheck, ClipboardList, Sparkles } from 'lucide-react';
import { AppFeature, AppUser, LogPengeluaranOps, MutationRecord, Project } from '../types';
import { formatCurrencyIDR } from '../utils/formatters';
import { calculateMonthlyFinancialReports, calculateMonthlyOmzetDistributions } from '../utils/calculator';
import { PROSPECT_DEALS, SOP_STEPS, dealLabel, formatDateShort, isCancelled, isProspect, parseDate, relativeDay, todayLocal } from '../utils/status';
import { ESCROW_DAYS, allocationShortfall, heldClientFunds } from '../features/finance/funds';
import { InfoTip } from '../components/ui/InfoTip';
import type { MutationPrefill } from './finance/AccountsPage';

interface OverviewPageProps {
  projects: Project[];
  expenses: LogPengeluaranOps[];
  mutations: MutationRecord[];
  currentUser: AppUser;
  permissions: AppFeature[];
  onNewProject: () => void;
  /** Opens the mutasi form on Keuangan → Rekening, pre-filled */
  onRecordTransfer: (prefill: MutationPrefill) => void;
}

const SOP_FIELDS = SOP_STEPS.map(s => s.key);
const parseLocalDate = (value?: string) => parseDate(value);
const daysUntil = (date: Date, today: Date) => Math.round((date.getTime() - today.getTime()) / 86_400_000);
/** Past deal events stay on the dashboard this many days, until marked Selesai */
const RECENT_DAYS = 7;

const container = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const item = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as const } } };

export const OverviewPage: React.FC<OverviewPageProps> = ({ projects, expenses, mutations, currentUser, permissions, onNewProject, onRecordTransfer }) => {
  const today = useMemo(() => todayLocal(), []);
  const canFinance = permissions.includes('view_financial_reports');

  const hour = new Date().getHours();
  const greeting = hour >= 4 && hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';
  const firstName = (currentUser.name || '').split(/[\s(&]/)[0] || 'Tim';

  const active = useMemo(() => projects.filter(p => !isCancelled(p)), [projects]);

  const agenda = useMemo(
    () =>
      active
        .map(p => ({ p, date: parseLocalDate(p.eventDate) }))
        .filter((x): x is { p: Project; date: Date } => {
          if (!x.date) return false;
          const days = daysUntil(x.date, today);
          return days <= 30 && (days >= 0 || (days >= -RECENT_DAYS && x.p.dealStatus !== 'Completed'));
        })
        .filter(x => !PROSPECT_DEALS.includes(x.p.dealStatus))
        .sort((a, b) => a.date.getTime() - b.date.getTime()),
    [active, today]
  );
  const upcoming = useMemo(() => agenda.filter(x => daysUntil(x.date, today) >= 0), [agenda, today]);

  const urgentBills = useMemo(
    () =>
      active
        .filter(p => (p.sisaTagihanTotal || 0) > 0 && !PROSPECT_DEALS.includes(p.dealStatus))
        .map(p => ({ p, date: parseLocalDate(p.eventDate) }))
        .filter((x): x is { p: Project; date: Date } => !!x.date && daysUntil(x.date, today) <= 14)
        .sort((a, b) => a.date.getTime() - b.date.getTime()),
    [active, today]
  );

  const unpaidCrew = useMemo(
    () =>
      active.filter(p => {
        const d = parseLocalDate(p.eventDate);
        return d && daysUntil(d, today) < 0 && p.crewPayrollStatus !== 'Paid' && !PROSPECT_DEALS.includes(p.dealStatus);
      }),
    [active, today]
  );

  const sopBehind = useMemo(
    () =>
      upcoming.filter(({ p, date }) => {
        const days = daysUntil(date, today);
        return (days <= 14 && p.sopHMin14DataClient !== 'Done') || (days <= 7 && p.sopHMin7ConfirmDeviceCrew !== 'Done');
      }),
    [upcoming, today]
  );

  const escrowMoves = useMemo(() => heldClientFunds(projects, mutations).filter(h => h.action), [projects, mutations]);
  const owed = useMemo(
    () => allocationShortfall(calculateMonthlyOmzetDistributions(today.getFullYear(), projects, expenses, mutations), today.getMonth()),
    [projects, expenses, mutations, today]
  );

  const pipeline = useMemo(() => projects.filter(p => PROSPECT_DEALS.includes(p.dealStatus)), [projects]);
  const pipelineValue = pipeline.reduce((sum, p) => sum + (p.totalFinal || p.totalAwal || p.basePrice || 0), 0);

  const thisMonth = useMemo(() => {
    const reports = calculateMonthlyFinancialReports(today.getFullYear(), projects, expenses);
    return reports[today.getMonth()];
  }, [projects, expenses, today]);
  const outstanding = active.filter(p => !isProspect(p)).reduce((sum, p) => sum + Math.max(0, p.sisaTagihanTotal || 0), 0);

  const moneyActions = canFinance ? escrowMoves.length + (owed.gaji > 0 ? 1 : 0) + (owed.laba > 0 ? 1 : 0) : 0;
  const actionCount = urgentBills.length + unpaidCrew.length + sopBehind.length + moneyActions;
  const monthLabel = today.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-10">
      {/* Hero */}
      <motion.section variants={item} className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow mb-4">
            {today.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
          <h1 className="font-serif text-4xl font-normal leading-[1.02] tracking-tight text-zinc-900 md:text-6xl">
            {greeting}, <span className="italic text-zinc-400">{firstName}.</span>
          </h1>
          <p className="mt-4 max-w-xl text-sm font-light text-zinc-500 md:text-base">
            {upcoming.length > 0
              ? `${upcoming.length} event dalam 30 hari ke depan${actionCount > 0 ? ` · ${actionCount} hal perlu ditindaklanjuti` : ' · semua terkendali'}.`
              : 'Belum ada event terjadwal dalam 30 hari ke depan.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/jadwal" className="btn-ghost">
            Lihat jadwal <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </motion.section>

      {/* KPI strip */}
      {canFinance && (
        <motion.section variants={item}>
          <div className="mb-3 flex items-baseline justify-between">
            <p className="eyebrow">Bulan ini · {monthLabel}</p>
            <Link to="/keuangan/laporan" className="text-xs font-medium text-zinc-500 hover:text-zinc-900">
              Laporan lengkap →
            </Link>
          </div>
          <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white lg:grid-cols-4">
            {[
              {
                label: 'Kas masuk',
                value: thisMonth?.totalKasMasukCashBasis || 0,
                hint: 'DP & pelunasan diterima',
                info: 'Uang klien yang benar-benar diterima bulan ini (DP, pelunasan 1, pelunasan akhir), dihitung dari tanggal bayarnya. Angka ini yang dibagi 50% operasional, 30% gaji founder, 20% laba.'
              },
              {
                label: 'Nilai event',
                value: thisMonth?.totalNilaiKontrakAkrual || 0,
                hint: `${thisMonth?.projectEventTerlaksana || 0} event bulan ini`,
                info: 'Total nilai kontrak event deal yang tanggal acaranya jatuh di bulan ini, sudah dibayar lunas atau belum.'
              },
              {
                label: 'Laba akrual',
                value: thisMonth?.labaAkrual || 0,
                hint:
                  thisMonth && thisMonth.totalNilaiKontrakAkrual > 0
                    ? `Margin ${Math.round((thisMonth.labaAkrual / thisMonth.totalNilaiKontrakAkrual) * 100)}%`
                    : 'Setelah HPP & biaya ops',
                info: 'Nilai event bulan ini dikurangi HPP event dan biaya operasional kantor. Ini untung di atas kertas, bukan saldo rekening.'
              },
              {
                label: 'Belum tertagih',
                value: outstanding,
                hint: 'Sisa tagihan project yang sudah deal',
                info: 'Total sisa tagihan semua project yang sudah deal, dari bulan mana pun. Uang yang masih harus ditagih ke klien.'
              }
            ].map((kpi, i) => (
              <div key={kpi.label} className={`p-5 md:p-6 ${i % 2 === 1 ? 'border-l' : ''} ${i >= 2 ? 'border-t lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''} border-zinc-200/80`}>
                <div className="flex items-center gap-1.5">
                  <p className="eyebrow !text-zinc-400">{kpi.label}</p>
                  <InfoTip label={kpi.label}>{kpi.info}</InfoTip>
                </div>
                <p className={`mt-3 font-serif text-2xl tracking-tight md:text-[1.75rem] ${kpi.value < 0 ? 'text-rose-600' : 'text-zinc-900'}`}>
                  {formatCurrencyIDR(kpi.value)}
                </p>
                <p className="mt-1 text-xs font-light text-zinc-400">{kpi.hint}</p>
              </div>
            ))}
          </div>
        </motion.section>
      )}

      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        {/* Upcoming events */}
        <motion.section variants={item}>
          <div className="mb-4 flex items-baseline justify-between">
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-2xl font-normal text-zinc-900">
                Event <span className="italic text-zinc-400">terdekat</span>
              </h2>
              <InfoTip label="Event terdekat">
                Event deal dalam 30 hari ke depan, ditambah event {RECENT_DAYS} hari terakhir yang belum ditandai Selesai. Garis di tiap kartu
                menunjukkan progres 6 langkah SOP. Klik kartu untuk membuka project.
              </InfoTip>
            </div>
            <Link to="/jadwal" className="text-xs font-medium text-zinc-500 hover:text-zinc-900">
              Semua jadwal →
            </Link>
          </div>

          {agenda.length === 0 ? (
            <div className="card flex flex-col items-center px-6 py-14 text-center">
              <Sparkles className="h-6 w-6 text-zinc-300" />
              <p className="mt-4 font-serif text-xl text-zinc-900">
                Kalender masih <span className="italic text-zinc-400">kosong.</span>
              </p>
              <p className="mt-2 max-w-sm text-sm font-light text-zinc-500">
                Event dengan status deal dalam 30 hari ke depan akan muncul di sini lengkap dengan progres SOP-nya.
              </p>
              <button onClick={onNewProject} className="btn-pill mt-6">
                Tambah project
              </button>
            </div>
          ) : (
            <ul className="space-y-3">
              {agenda.map(({ p, date }) => {
                const days = daysUntil(date, today);
                const sopDone = SOP_FIELDS.filter(f => p[f] === 'Done').length;
                return (
                  <li key={p.id}>
                    <Link
                      to={`/project/${p.id}`}
                      className="card group flex items-stretch gap-5 p-4 transition-all hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-lg hover:shadow-zinc-900/5 md:p-5"
                    >
                      <div className="flex w-14 shrink-0 flex-col items-center justify-center border-r border-zinc-100 pr-5">
                        <span className="font-serif text-3xl leading-none text-zinc-900">{date.getDate()}</span>
                        <span className="eyebrow mt-1.5 !text-[9px]">{date.toLocaleDateString('id-ID', { month: 'short' })}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className="truncate font-medium text-zinc-900">{p.client}</p>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                              days < 0 ? 'bg-amber-50 text-amber-700' : days <= 3 ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-600'
                            }`}
                          >
                            {days < 0 ? `${relativeDay(days)} · belum ditandai selesai` : relativeDay(days)}
                          </span>
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {p.venue || 'Venue belum diisi'}
                          </span>
                          <span className="flex items-center gap-1">
                            <Users className="h-3 w-3" /> {p.guestCount || 0} pax · {p.packageName}
                          </span>
                          {p.startTime && <span className="font-mono">{p.startTime}</span>}
                        </p>
                        <div className="mt-3 flex items-center gap-3">
                          <div className="flex flex-1 gap-1" title={`SOP ${sopDone}/6 selesai`}>
                            {SOP_FIELDS.map(f => (
                              <span key={f} className={`h-1 flex-1 rounded-full ${p[f] === 'Done' ? 'bg-zinc-900' : p[f] === 'On Progress' ? 'bg-zinc-400' : 'bg-zinc-200'}`} />
                            ))}
                          </div>
                          <span className="font-mono text-[10px] text-zinc-400">SOP {sopDone}/6</span>
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </motion.section>

        {/* Action items */}
        <motion.section variants={item}>
          <div className="mb-4 flex items-center gap-2">
            <h2 className="font-serif text-2xl font-normal text-zinc-900">
              Perlu <span className="italic text-zinc-400">tindakan</span>
            </h2>
            <InfoTip label="Perlu tindakan">
              Daftar pekerjaan yang perlu ditindaklanjuti: tagihan, SOP, honor kru, dan pemindahan dana. Klik baris untuk langsung ke halamannya.
              Kalau kosong, semua beres.
            </InfoTip>
          </div>
          <div className="card divide-y divide-zinc-100">
            {actionCount === 0 && (
              <div className="flex items-center gap-3 p-5 text-sm text-zinc-500">
                <ShieldCheck className="h-5 w-5 text-emerald-600" /> Tidak ada yang tertunda. Semua beres.
              </div>
            )}

            {urgentBills.length > 0 && (
              <ActionGroup
                icon={HandCoins}
                title="Tagihan mendesak"
                subtitle="Event ≤ 14 hari / sudah lewat, belum lunas"
                info="Event yang tinggal 14 hari lagi atau sudah lewat tapi masih ada sisa tagihan. Klik untuk membuka invoice dan menagih pelunasan."
              >
                {urgentBills.map(({ p, date }) => (
                  <ActionRow key={p.id} to={`/invoice/${p.id}`} label={p.client} meta={relativeDay(daysUntil(date, today))} value={formatCurrencyIDR(p.sisaTagihanTotal)} />
                ))}
              </ActionGroup>
            )}

            {sopBehind.length > 0 && (
              <ActionGroup
                icon={ClipboardList}
                title="SOP tertinggal"
                subtitle="Data klien H-14 / konfirmasi kru H-7 belum selesai"
                info="Data klien harus lengkap paling lambat H-14, device & kru dikonfirmasi paling lambat H-7. Klik untuk memperbarui di SOP tracker."
              >
                {sopBehind.map(({ p, date }) => (
                  <ActionRow key={p.id} to="/jadwal/sop" label={p.client} meta={relativeDay(daysUntil(date, today))} />
                ))}
              </ActionGroup>
            )}

            {unpaidCrew.length > 0 && (
              <ActionGroup
                icon={Users}
                title="Honor kru belum dibayar"
                subtitle="Event sudah lewat"
                info="Event yang sudah selesai tapi honor kru belum ditandai lunas. Menampilkan 5 teratas; klik untuk mencatat pembayaran di Honor Kru."
              >
                {unpaidCrew.slice(0, 5).map(p => (
                  <ActionRow key={p.id} to="/keuangan/honor-kru" label={p.client} meta={`Acara ${formatDateShort(p.eventDate)}`} />
                ))}
              </ActionGroup>
            )}

            {moneyActions > 0 && (
              <ActionGroup
                icon={Wallet}
                title="Pindahkan dana"
                subtitle={`Escrow DP (acara > H-${ESCROW_DAYS}) & alokasi 30/20 tahun ini`}
                info={`Uang klien untuk acara yang masih lebih dari ${ESCROW_DAYS} hari lagi diamankan di Escrow, lalu dikembalikan ke Operasional saat acara tinggal ≤ ${ESCROW_DAYS} hari atau batal. Kas masuk juga harus dipindah 30% ke gaji founder dan 20% ke rekening laba. Klik untuk mencatat transfernya.`}
              >
                {escrowMoves.slice(0, 5).map(h => (
                  <ActionRow
                    key={h.project.id}
                    to="/keuangan/rekening"
                    label={h.project.client}
                    meta={`${h.action === 'secure' ? 'Operasional → Escrow' : 'Escrow → Operasional'} · ${isCancelled(h.project) ? 'acara batal' : relativeDay(h.days)}`}
                    value={formatCurrencyIDR(h.amount)}
                  />
                ))}
                {owed.gaji > 0 && (
                  <ActionRow
                    onClick={() => onRecordTransfer({ dariRekening: 'OPERASIONAL', keRekening: 'TIM INTERNAL', kategori: 'Gaji founder', nominal: owed.gaji, keterangan: 'Gaji founder 30%' })}
                    label="Gaji founder 30%"
                    meta="Belum dibayarkan dari kas masuk"
                    value={formatCurrencyIDR(owed.gaji)}
                  />
                )}
                {owed.laba > 0 && (
                  <ActionRow
                    onClick={() => onRecordTransfer({ dariRekening: 'OPERASIONAL', keRekening: 'LABA', kategori: 'Tarik laba', nominal: owed.laba, keterangan: 'Laba ditahan 20%' })}
                    label="Laba ditahan 20%"
                    meta="Belum dipindah ke rekening laba"
                    value={formatCurrencyIDR(owed.laba)}
                  />
                )}
              </ActionGroup>
            )}
          </div>

          {/* Pipeline */}
          <div className="mt-8 overflow-hidden rounded-2xl bg-ink p-6 text-white">
            <div className="flex items-center gap-1.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Pipeline prospek</p>
              <InfoTip label="Pipeline prospek" className="text-white/30 hover:text-white">
                Total nilai penawaran yang belum deal (Follow up, Pitching, Draft penawaran). Belum dihitung di laporan keuangan sampai statusnya
                jadi Deal.
              </InfoTip>
            </div>
            <p className="mt-3 font-serif text-3xl">{formatCurrencyIDR(pipelineValue)}</p>
            <p className="mt-1 text-xs font-light text-white/50">
              {pipeline.length} prospek berstatus Follow Up / Pitching / Draft
            </p>
            {pipeline.length > 0 && (
              <ul className="mt-5 space-y-2 border-t border-white/10 pt-4">
                {pipeline.slice(0, 4).map(p => (
                  <li key={p.id}>
                    <Link to={`/project/${p.id}`} className="flex items-center justify-between text-xs text-white/80 hover:text-white">
                      <span className="truncate">{p.client}</span>
                      <span className="ml-3 shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[10px] text-white/60">{dealLabel(p.dealStatus)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </motion.section>
      </div>
    </motion.div>
  );
};

const ActionGroup: React.FC<{ icon: React.ElementType; title: string; subtitle: string; info: string; children: React.ReactNode }> = ({
  icon: Icon,
  title,
  subtitle,
  info,
  children
}) => (
  <div className="p-4">
    <div className="mb-2 flex items-start gap-3 px-2">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-zinc-900" />
      <div>
        <div className="flex items-center gap-1">
          <p className="text-sm font-semibold text-zinc-900">{title}</p>
          <InfoTip label={title}>{info}</InfoTip>
        </div>
        <p className="text-[11px] text-zinc-400">{subtitle}</p>
      </div>
    </div>
    <div className="pl-7">{children}</div>
  </div>
);

/** A link to the page that resolves the item, or a button that starts resolving it right away */
const ActionRow: React.FC<{ to?: string; onClick?: () => void; label: string; meta: string; value?: string }> = ({ to, onClick, label, meta, value }) => {
  const className = 'flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-xs hover:bg-zinc-50';
  const body = (
    <>
      <span className="min-w-0">
        <span className="block truncate font-medium text-zinc-800">{label}</span>
        <span className="text-[11px] text-zinc-400">{meta}</span>
      </span>
      {value && <span className="shrink-0 font-mono text-[11px] font-semibold text-zinc-900">{value}</span>}
    </>
  );
  return to ? (
    <Link to={to} className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {body}
    </button>
  );
};
