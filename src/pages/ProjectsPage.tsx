import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { MoreHorizontal, ReceiptText, Copy, Trash2, Table2, Rows3, SlidersHorizontal, X, FolderOpen } from 'lucide-react';
import { AppFeature, FilterState, Project } from '../types';
import { formatCurrencyIDR } from '../utils/formatters';
import { Badge } from '../components/ui/Card';
import { useFeedback } from '../components/ui/Feedback';
import { dealLabel, dealTone, paymentLabel, paymentTone } from '../utils/status';
import { TEAM_LEADS } from '../data/initialData';

interface ProjectsPageProps {
  /** Already filtered by App's search/filters & sorted */
  projects: Project[];
  allProjects: Project[];
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
  onResetFilters: () => void;
  onDuplicate: (project: Project) => void;
  onDelete: (id: string) => void;
  permissions: AppFeature[];
  /** Rendered instead of the list when the spreadsheet mode route is active */
  spreadsheet?: React.ReactNode;
}

type StageKey = 'all' | 'prospek' | 'deal' | 'selesai' | 'batal';

const STAGES: { key: StageKey; label: string; match: (p: Project) => boolean }[] = [
  { key: 'all', label: 'Semua', match: () => true },
  { key: 'prospek', label: 'Prospek', match: p => ['Follow Up', 'Pitching', 'Draft'].includes(p.dealStatus) },
  { key: 'deal', label: 'Deal', match: p => p.dealStatus === 'Deal (Kontrak+DP)' || p.dealStatus === 'Deal (Lunas)' },
  { key: 'selesai', label: 'Selesai', match: p => p.dealStatus === 'Completed' },
  { key: 'batal', label: 'Batal', match: p => p.dealStatus === 'Lost' }
];

const SOP_FIELDS: (keyof Project)[] = [
  'sopHMin14DataClient',
  'sopHMin10BriefingDemo',
  'sopHMin7ConfirmDeviceCrew',
  'sopHMin1BriefingAkhirCrew',
  'sopHariHEksekusi',
  'sopHPlus1LaporanTerkirim'
];

function eventDateParts(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return { day: d, month: date.toLocaleDateString('id-ID', { month: 'short' }), year: y };
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({
  projects,
  allProjects,
  filters,
  onFiltersChange,
  onResetFilters,
  onDuplicate,
  onDelete,
  permissions,
  spreadsheet
}) => {
  const navigate = useNavigate();
  const { confirm } = useFeedback();
  const [stage, setStage] = useState<StageKey>('all');
  const [menuId, setMenuId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const canDelete = permissions.includes('delete_row');

  const years = useMemo(() => {
    const set = new Set<number>([new Date().getFullYear()]);
    allProjects.forEach(p => p.eventYear && set.add(p.eventYear));
    return Array.from(set).sort();
  }, [allProjects]);

  const visible = useMemo(() => projects.filter(STAGES.find(s => s.key === stage)!.match), [projects, stage]);
  const totals = useMemo(
    () => ({
      nilai: visible.reduce((s, p) => s + (p.totalFinal || p.totalAwal || 0), 0),
      terbayar: visible.reduce((s, p) => s + (p.dpAmount || 0) + (p.pelunasan1Amount || 0) + (p.pelunasanFinalAmount || 0), 0),
      sisa: visible.reduce((s, p) => s + Math.max(0, p.sisaTagihanTotal || 0), 0)
    }),
    [visible]
  );

  const extraFilterCount = [filters.paymentStatus, filters.picLead, filters.serviceType, filters.yearFilter !== 'all' ? filters.yearFilter : ''].filter(Boolean).length;

  const selectClass = 'rounded-full border border-zinc-200 bg-white px-3.5 py-2 text-xs text-zinc-700 focus:border-zinc-900';

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex w-max items-center gap-1 rounded-full border border-zinc-200 bg-white p-1">
          {STAGES.map(s => {
            const count = projects.filter(s.match).length;
            const active = stage === s.key;
            return (
              <button
                key={s.key}
                onClick={() => setStage(s.key)}
                className={`relative z-10 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${active ? 'text-white' : 'text-zinc-500 hover:text-zinc-900'}`}
              >
                {active && <motion.span layoutId="stage-pill" className="absolute inset-0 -z-10 rounded-full bg-zinc-900" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                {s.label}
                <span className={`ml-1.5 font-mono text-[10px] ${active ? 'text-white/60' : 'text-zinc-400'}`}>{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setShowFilters(v => !v)} className={`btn-ghost ${extraFilterCount ? '!border-zinc-900 !text-zinc-900' : ''}`}>
            <SlidersHorizontal className="h-3.5 w-3.5" /> Filter
            {extraFilterCount > 0 && <span className="rounded-full bg-zinc-900 px-1.5 font-mono text-[10px] text-white">{extraFilterCount}</span>}
          </button>
          <div className="flex items-center rounded-full border border-zinc-200 bg-white p-1">
            <Link to="/project" className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${!spreadsheet ? 'bg-zinc-100 font-semibold text-zinc-900' : 'text-zinc-500'}`}>
              <Rows3 className="h-3.5 w-3.5" /> Daftar
            </Link>
            <Link to="/project/spreadsheet" className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${spreadsheet ? 'bg-zinc-100 font-semibold text-zinc-900' : 'text-zinc-500'}`}>
              <Table2 className="h-3.5 w-3.5" /> Spreadsheet
            </Link>
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {showFilters && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-zinc-200/80 bg-white p-3">
              <select className={selectClass} value={filters.yearFilter} onChange={e => onFiltersChange({ ...filters, yearFilter: e.target.value })}>
                <option value="all">Semua tahun</option>
                {years.map(y => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
              <select className={selectClass} value={filters.paymentStatus} onChange={e => onFiltersChange({ ...filters, paymentStatus: e.target.value })}>
                <option value="">Semua pembayaran</option>
                {['Belum Lunas', 'DP Paid', 'LUNAS (PRA-ACARA)', 'Sisa Tagihan Pasca Acara', 'LUNAS FINAL'].map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <select className={selectClass} value={filters.picLead} onChange={e => onFiltersChange({ ...filters, picLead: e.target.value })}>
                <option value="">Semua PIC</option>
                {Array.from(new Set([...TEAM_LEADS, ...allProjects.map(p => p.picTandaSapa).filter(Boolean)])).map(l => (
                  <option key={l}>{l}</option>
                ))}
              </select>
              <select className={selectClass} value={filters.serviceType} onChange={e => onFiltersChange({ ...filters, serviceType: e.target.value })}>
                <option value="">Semua layanan</option>
                {['Paket Digital Guestbook', 'Digital Guestbook + RSVP', 'RSVP Saja', 'Custom / Exclusive VIP'].map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              {(extraFilterCount > 0 || filters.search) && (
                <button onClick={onResetFilters} className="ml-auto flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900">
                  <X className="h-3.5 w-3.5" /> Reset
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {filters.search && (
        <p className="text-xs text-zinc-500">
          Hasil pencarian <span className="font-semibold text-zinc-900">“{filters.search}”</span> — {projects.length} project
        </p>
      )}

      {spreadsheet ? (
        <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white">{spreadsheet}</div>
      ) : (
        <>
          {/* Totals */}
          <div className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-zinc-200/80 bg-zinc-200/80">
            {[
              { label: 'Nilai kontrak', value: totals.nilai },
              { label: 'Sudah diterima', value: totals.terbayar },
              { label: 'Sisa tagihan', value: totals.sisa }
            ].map(t => (
              <div key={t.label} className="bg-white px-4 py-4 md:px-6">
                <p className="eyebrow !text-zinc-400">{t.label}</p>
                <p className="mt-2 font-serif text-lg text-zinc-900 md:text-2xl">{formatCurrencyIDR(t.value)}</p>
              </div>
            ))}
          </div>

          {visible.length === 0 ? (
            <div className="card flex flex-col items-center px-6 py-16 text-center">
              <FolderOpen className="h-7 w-7 text-zinc-300" />
              <p className="mt-4 font-serif text-xl text-zinc-900">
                Belum ada <span className="italic text-zinc-400">project.</span>
              </p>
              <p className="mt-2 max-w-sm text-sm font-light text-zinc-500">
                {allProjects.length === 0 ? 'Tambahkan klien pertama lewat tombol “Project baru” di kanan atas.' : 'Tidak ada project yang cocok dengan filter ini.'}
              </p>
            </div>
          ) : (
            // No overflow-hidden here: it would clip the row action menu
            <div className="card">
              <div className="hidden grid-cols-[72px_minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_120px_40px] items-center gap-4 border-b border-zinc-100 px-5 py-3 md:grid">
                {['Tanggal', 'Klien', 'Paket', 'Nilai', 'Sisa', 'Status', ''].map(h => (
                  <span key={h} className="eyebrow !text-zinc-400">
                    {h}
                  </span>
                ))}
              </div>
              <motion.ul initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.03 } } }} className="divide-y divide-zinc-100">
                {visible.map(p => {
                  const d = eventDateParts(p.eventDate);
                  const sopDone = SOP_FIELDS.filter(f => p[f] === 'Done').length;
                  return (
                    <motion.li
                      key={p.id}
                      variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }}
                      onClick={() => navigate(`/project/${p.id}`)}
                      className="group relative grid cursor-pointer grid-cols-[56px_1fr_auto] items-center gap-4 px-4 py-4 transition-colors last:rounded-b-2xl hover:bg-zinc-50 max-md:first:rounded-t-2xl md:grid-cols-[72px_minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_120px_40px] md:px-5"
                    >
                      <div className="text-center">
                        {d ? (
                          <>
                            <p className="font-serif text-2xl leading-none text-zinc-900">{d.day}</p>
                            <p className="eyebrow mt-1 !text-[9px]">
                              {d.month} {String(d.year).slice(2)}
                            </p>
                          </>
                        ) : (
                          <p className="text-xs text-zinc-300">—</p>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-900">{p.client}</p>
                        <p className="truncate text-xs text-zinc-400">
                          {p.venue || 'Venue belum diisi'}
                          {p.weddingOrganizer ? ` · ${p.weddingOrganizer}` : ''}
                        </p>
                        <div className="mt-2 flex items-center gap-2 md:hidden">
                          <Badge tone={dealTone(p.dealStatus)}>{dealLabel(p.dealStatus)}</Badge>
                          <span className="font-mono text-[11px] text-zinc-500">{formatCurrencyIDR(p.totalFinal)}</span>
                        </div>
                      </div>
                      <div className="hidden min-w-0 md:block">
                        <p className="text-sm text-zinc-800">{p.packageName}</p>
                        <div className="mt-1.5 flex items-center gap-2">
                          <span className="text-xs text-zinc-400">{p.guestCount || 0} pax</span>
                          <span className="flex gap-0.5" title={`SOP ${sopDone}/6`}>
                            {SOP_FIELDS.map(f => (
                              <span key={f} className={`h-1 w-2.5 rounded-full ${p[f] === 'Done' ? 'bg-zinc-900' : 'bg-zinc-200'}`} />
                            ))}
                          </span>
                        </div>
                      </div>
                      <p className="hidden font-mono text-xs text-zinc-800 md:block">{formatCurrencyIDR(p.totalFinal || p.totalAwal)}</p>
                      <p className={`hidden font-mono text-xs md:block ${(p.sisaTagihanTotal || 0) > 0 ? 'font-semibold text-zinc-900' : 'text-emerald-600'}`}>
                        {(p.sisaTagihanTotal || 0) > 0 ? formatCurrencyIDR(p.sisaTagihanTotal) : 'Lunas'}
                      </p>
                      <div className="hidden flex-col items-start gap-1 md:flex">
                        <Badge tone={dealTone(p.dealStatus)}>{dealLabel(p.dealStatus)}</Badge>
                        <Badge tone={paymentTone(p.paymentStatus)}>{paymentLabel(p.paymentStatus)}</Badge>
                      </div>
                      <div className="relative justify-self-end" onClick={e => e.stopPropagation()}>
                        <button
                          onClick={() => setMenuId(menuId === p.id ? null : p.id)}
                          className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-900"
                          aria-label="Aksi project"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                        <AnimatePresence>
                          {menuId === p.id && (
                            <motion.div
                              initial={{ opacity: 0, scale: 0.96, y: -4 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.96, y: -4 }}
                              transition={{ duration: 0.12 }}
                              className="absolute right-0 top-full z-20 mt-1 w-44 rounded-xl border border-zinc-200 bg-white p-1 shadow-xl"
                              onMouseLeave={() => setMenuId(null)}
                            >
                              <Link to={`/invoice/${p.id}`} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-700 hover:bg-zinc-100">
                                <ReceiptText className="h-3.5 w-3.5" /> Buat invoice
                              </Link>
                              <button
                                onClick={() => {
                                  onDuplicate(p);
                                  setMenuId(null);
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-700 hover:bg-zinc-100"
                              >
                                <Copy className="h-3.5 w-3.5" /> Duplikat
                              </button>
                              {canDelete && (
                                <button
                                  onClick={async () => {
                                    setMenuId(null);
                                    const ok = await confirm({ title: `Hapus ${p.client}?`, message: 'Project dihapus dari Firestore untuk semua perangkat.', confirmLabel: 'Hapus project', danger: true });
                                    if (ok) onDelete(p.id);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Hapus
                                </button>
                              )}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </motion.li>
                  );
                })}
              </motion.ul>
            </div>
          )}
        </>
      )}
    </div>
  );
};
