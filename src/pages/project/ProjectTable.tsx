import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowUp, CheckCheck, Copy, Download, Trash2 } from 'lucide-react';
import { Project } from '../../types';
import { Segmented } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useFeedback } from '../../components/ui/Feedback';
import { formatCurrencyIDR } from '../../utils/formatters';
import { DEAL_OPTIONS, SOP_STEPS, formatDateShort, isoToday, paymentLabel, sopDoneCount } from '../../utils/status';
import { downloadCsv } from '../finance/financeShared';

interface ProjectTableProps {
  projects: Project[];
  sortField: keyof Project;
  sortDirection: 'asc' | 'desc';
  onSort: (field: keyof Project) => void;
  onOpen: (p: Project) => void;
  onUpdate: (id: string, patch: Partial<Project>) => void;
  onDuplicate: (p: Project) => void;
  onDelete: (id: string) => void;
  canDelete: boolean;
}

type View = 'ringkas' | 'keuangan' | 'tim';

interface Col {
  key: string;
  label: string;
  sort?: keyof Project;
  align?: 'right' | 'center';
  width: string;
  cell: (p: Project) => React.ReactNode;
  total?: (rows: Project[]) => React.ReactNode;
}

const rp = formatCurrencyIDR;
const sum = (rows: Project[], f: (p: Project) => number) => rows.reduce((s, p) => s + (f(p) || 0), 0);
const money = (v: number, muted = false) => <span className={`font-mono text-xs tabular-nums ${v === 0 ? 'text-zinc-300' : muted ? 'text-zinc-500' : 'text-zinc-800'}`}>{v === 0 ? '—' : rp(v)}</span>;

/** Dense, sortable grid for bulk review — the editor stays the place for detailed changes */
export const ProjectTable: React.FC<ProjectTableProps> = ({ projects, sortField, sortDirection, onSort, onOpen, onUpdate, onDuplicate, onDelete, canDelete }) => {
  const { toast, confirm } = useFeedback();
  const [view, setView] = useState<View>('ringkas');
  const [selected, setSelected] = useState<string[]>([]);
  const selectedRows = projects.filter(p => selected.includes(p.id));

  const columns = useMemo<Col[]>(() => {
    const base: Col[] = [
      { key: 'date', label: 'Tanggal', sort: 'eventDate', width: 'w-28', cell: p => <span className="text-xs text-zinc-600">{formatDateShort(p.eventDate)}</span> }
    ];
    if (view === 'ringkas')
      return [
        ...base,
        { key: 'venue', label: 'Venue', sort: 'venue', width: 'min-w-[160px]', cell: p => <span className="text-xs text-zinc-600">{p.venue || '—'}</span> },
        { key: 'pkg', label: 'Paket', sort: 'packageName', width: 'w-28', cell: p => <span className="text-xs text-zinc-700">{p.packageName}</span> },
        { key: 'guest', label: 'Tamu', sort: 'guestCount', align: 'right', width: 'w-20', cell: p => <span className="font-mono text-xs text-zinc-700">{p.guestCount || 0}</span>, total: r => <span className="font-mono text-xs">{sum(r, p => p.guestCount)}</span> },
        {
          key: 'deal',
          label: 'Status',
          sort: 'dealStatus',
          width: 'w-40',
          cell: p => (
            <select
              value={p.dealStatus}
              onClick={e => e.stopPropagation()}
              onChange={e => onUpdate(p.id, { dealStatus: e.target.value as Project['dealStatus'] })}
              className="w-full cursor-pointer rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xs text-zinc-800 hover:border-zinc-200 focus:border-zinc-900"
              aria-label={`Status ${p.client}`}
            >
              {DEAL_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          )
        },
        { key: 'total', label: 'Nilai', sort: 'totalFinal', align: 'right', width: 'w-32', cell: p => money(p.totalFinal || 0), total: r => money(sum(r, p => p.totalFinal)) },
        { key: 'sisa', label: 'Sisa', sort: 'sisaTagihanTotal', align: 'right', width: 'w-32', cell: p => money(Math.max(0, p.sisaTagihanTotal || 0)), total: r => money(sum(r, p => Math.max(0, p.sisaTagihanTotal || 0))) }
      ];
    if (view === 'keuangan')
      return [
        ...base,
        { key: 'total', label: 'Nilai', sort: 'totalFinal', align: 'right', width: 'w-32', cell: p => money(p.totalFinal || 0), total: r => money(sum(r, p => p.totalFinal)) },
        { key: 'dp', label: 'DP', sort: 'dpAmount', align: 'right', width: 'w-28', cell: p => money(p.dpAmount || 0, true), total: r => money(sum(r, p => p.dpAmount)) },
        { key: 'paid', label: 'Pelunasan', align: 'right', width: 'w-28', cell: p => money((p.pelunasan1Amount || 0) + (p.pelunasanFinalAmount || 0), true), total: r => money(sum(r, p => (p.pelunasan1Amount || 0) + (p.pelunasanFinalAmount || 0))) },
        { key: 'sisa', label: 'Sisa', sort: 'sisaTagihanTotal', align: 'right', width: 'w-28', cell: p => money(Math.max(0, p.sisaTagihanTotal || 0)), total: r => money(sum(r, p => Math.max(0, p.sisaTagihanTotal || 0))) },
        { key: 'pay', label: 'Pembayaran', width: 'w-32', cell: p => <span className="text-xs text-zinc-600">{paymentLabel(p.paymentStatus)}</span> },
        { key: 'hpp', label: 'HPP', sort: 'totalProductionCost', align: 'right', width: 'w-28', cell: p => money(p.totalProductionCost || 0, true), total: r => money(sum(r, p => p.totalProductionCost)) },
        {
          key: 'laba',
          label: 'Laba',
          sort: 'netProfit',
          align: 'right',
          width: 'w-32',
          cell: p => <span className={`font-mono text-xs ${(p.netProfit || 0) < 0 ? 'text-rose-600' : 'text-zinc-900'}`}>{rp(p.netProfit || 0)}</span>,
          total: r => money(sum(r, p => p.netProfit))
        },
        { key: 'margin', label: 'Margin', sort: 'profitMarginPct', align: 'right', width: 'w-20', cell: p => <span className="font-mono text-xs text-zinc-500">{(p.profitMarginPct || 0).toFixed(0)}%</span> }
      ];
    return [
      ...base,
      { key: 'spv', label: 'SPV', sort: 'picTandaSapa', width: 'w-28', cell: p => <span className="text-xs text-zinc-700">{p.picTandaSapa || '—'}</span> },
      { key: 'ops', label: 'Operator', width: 'min-w-[160px]', cell: p => <span className="text-xs text-zinc-600">{(p.picScans || []).filter(n => n && n !== '-').join(', ') || '—'}</span> },
      { key: 'wo', label: 'WO', sort: 'weddingOrganizer', width: 'min-w-[140px]', cell: p => <span className="text-xs text-zinc-600">{p.weddingOrganizer || '—'}</span> },
      ...SOP_STEPS.map(s => ({
        key: s.key as string,
        label: s.short,
        align: 'center' as const,
        width: 'w-16',
        cell: (p: Project) => (
          <span
            title={s.label}
            className={`inline-block h-2 w-2 rounded-full ${p[s.key] === 'Done' ? 'bg-zinc-900' : p[s.key] === 'On Progress' ? 'bg-zinc-400' : 'bg-zinc-200'}`}
          />
        )
      })),
      { key: 'sop', label: 'SOP', align: 'right', width: 'w-16', cell: p => <span className="font-mono text-xs text-zinc-500">{sopDoneCount(p)}/6</span> }
    ];
  }, [view, onUpdate]);

  const allChecked = projects.length > 0 && selected.length === projects.length;

  const exportCsv = (rows: Project[]) =>
    downloadCsv(
      `project-tandasapa-${isoToday()}.csv`,
      ['Klien', 'Tanggal', 'Jam', 'Venue', 'WO', 'Paket', 'Tamu', 'Status', 'Pembayaran', 'Nilai', 'DP', 'Pelunasan', 'Sisa', 'HPP', 'Laba', 'SPV', 'Kontak'],
      rows.map(p => [
        p.client,
        p.eventDate || '',
        p.startTime || '',
        p.venue || '',
        p.weddingOrganizer || '',
        p.packageName,
        p.guestCount || 0,
        p.dealStatus,
        paymentLabel(p.paymentStatus),
        p.totalFinal || 0,
        p.dpAmount || 0,
        (p.pelunasan1Amount || 0) + (p.pelunasanFinalAmount || 0),
        Math.max(0, p.sisaTagihanTotal || 0),
        p.totalProductionCost || 0,
        p.netProfit || 0,
        p.picTandaSapa || '',
        p.clientContact || ''
      ])
    );

  const bulkComplete = () => {
    selectedRows.forEach(p => onUpdate(p.id, { dealStatus: 'Completed', sopHariHEksekusi: 'Done', sopHPlus1LaporanTerkirim: 'Done' }));
    toast(`${selectedRows.length} project ditandai selesai`);
    setSelected([]);
  };
  const bulkDelete = async () => {
    const ok = await confirm({ title: `Hapus ${selectedRows.length} project?`, message: selectedRows.map(p => p.client).join(', '), confirmLabel: 'Hapus semua', danger: true });
    if (!ok) return;
    selectedRows.forEach(p => onDelete(p.id));
    setSelected([]);
  };

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3">
        <Segmented<View>
          layoutId="table-view"
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: 'ringkas', label: 'Ringkas' },
            { value: 'keuangan', label: 'Keuangan' },
            { value: 'tim', label: 'Tim & SOP' }
          ]}
        />
        <Button size="sm" icon={Download} onClick={() => exportCsv(projects)}>
          Ekspor CSV
        </Button>
      </div>

      <div className="overflow-auto" style={{ maxHeight: 'calc(100vh - 330px)' }}>
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead className="sticky top-0 z-20 bg-white">
            <tr className="border-b border-zinc-200">
              <th className="sticky left-0 z-30 w-10 bg-white px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={allChecked}
                  onChange={() => setSelected(allChecked ? [] : projects.map(p => p.id))}
                  className="h-3.5 w-3.5 rounded border-zinc-300 accent-zinc-900"
                  aria-label="Pilih semua"
                />
              </th>
              <SortHeader label="Klien" field="client" sortField={sortField} dir={sortDirection} onSort={onSort} className="sticky left-10 z-30 min-w-[200px] bg-white" />
              {columns.map(c =>
                c.sort ? (
                  <SortHeader key={c.key} label={c.label} field={c.sort} sortField={sortField} dir={sortDirection} onSort={onSort} className={`${c.width} ${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : ''}`} />
                ) : (
                  <th key={c.key} className={`whitespace-nowrap px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-400 ${c.width} ${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left'}`}>
                    {c.label}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {projects.map(p => {
              const checked = selected.includes(p.id);
              return (
                <tr key={p.id} onClick={() => onOpen(p)} className={`group cursor-pointer transition-colors ${checked ? 'bg-zinc-50' : 'bg-white hover:bg-zinc-50'}`}>
                  <td className="sticky left-0 z-10 bg-inherit px-3 py-2" onClick={e => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setSelected(checked ? selected.filter(id => id !== p.id) : [...selected, p.id])}
                      className="h-3.5 w-3.5 rounded border-zinc-300 accent-zinc-900"
                      aria-label={`Pilih ${p.client}`}
                    />
                  </td>
                  <td className="sticky left-10 z-10 bg-inherit px-3 py-2">
                    <p className="truncate text-sm font-medium text-zinc-900">{p.client}</p>
                    <p className="text-[10px] text-zinc-400">#{p.no}</p>
                  </td>
                  {columns.map(c => (
                    <td key={c.key} className={`whitespace-nowrap px-3 py-2 ${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : ''}`}>
                      {c.cell(p)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          <tfoot className="sticky bottom-0 z-20 bg-canvas">
            <tr className="border-t border-zinc-200">
              <td className="sticky left-0 bg-canvas" />
              <td className="sticky left-10 bg-canvas px-3 py-2.5 text-xs font-semibold text-zinc-900">{projects.length} project</td>
              {columns.map(c => (
                <td key={c.key} className={`whitespace-nowrap px-3 py-2.5 font-semibold ${c.align === 'right' ? 'text-right' : ''}`}>
                  {c.total?.(projects)}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      <AnimatePresence>
        {selected.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="absolute inset-x-0 bottom-14 z-30 mx-auto flex w-max items-center gap-1 rounded-full bg-ink px-2 py-1.5 text-white shadow-2xl"
          >
            <span className="px-3 text-xs">{selected.length} dipilih</span>
            <BarButton icon={CheckCheck} onClick={bulkComplete}>
              Tandai selesai
            </BarButton>
            <BarButton
              icon={Copy}
              onClick={() => {
                selectedRows.forEach(onDuplicate);
                toast(`${selectedRows.length} project diduplikat`);
                setSelected([]);
              }}
            >
              Duplikat
            </BarButton>
            <BarButton icon={Download} onClick={() => exportCsv(selectedRows)}>
              CSV
            </BarButton>
            {canDelete && (
              <BarButton icon={Trash2} onClick={bulkDelete} danger>
                Hapus
              </BarButton>
            )}
            <button type="button" onClick={() => setSelected([])} className="rounded-full px-3 py-1.5 text-xs text-white/50 hover:text-white">
              Batal
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const SortHeader: React.FC<{ label: string; field: keyof Project; sortField: keyof Project; dir: 'asc' | 'desc'; onSort: (f: keyof Project) => void; className?: string }> = ({
  label,
  field,
  sortField,
  dir,
  onSort,
  className = ''
}) => (
  <th className={`whitespace-nowrap px-3 py-2.5 text-left ${className}`}>
    <button
      type="button"
      onClick={() => onSort(field)}
      className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] ${sortField === field ? 'text-zinc-900' : 'text-zinc-400 hover:text-zinc-700'}`}
    >
      {label}
      {sortField === field && (dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
    </button>
  </th>
);

const BarButton: React.FC<{ icon: React.ElementType; onClick: () => void; danger?: boolean; children: React.ReactNode }> = ({ icon: Icon, onClick, danger, children }) => (
  <button type="button" onClick={onClick} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-colors ${danger ? 'text-rose-300 hover:bg-rose-500/20' : 'hover:bg-white/10'}`}>
    <Icon className="h-3.5 w-3.5" />
    {children}
  </button>
);
