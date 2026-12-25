import React, { useMemo, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { Project, SOPStatus } from '../../types';
import { Card, EmptyState, Segmented } from '../../components/ui/Card';
import { SOP_STEPS, daysFromToday, formatDateShort, isCancelled, isProspect, nextSopStatus, relativeDay, sopDoneCount, sopLabel } from '../../utils/status';

interface SopPageProps {
  projects: Project[];
  onUpdateSOP: (id: string, field: keyof Project, status: SOPStatus) => void;
  onOpenProject: (p: Project) => void;
}

/** Days before the event each step must be finished (negative = after the event) */
const DUE_OFFSET: Record<string, number> = {
  sopHMin14DataClient: 14,
  sopHMin10BriefingDemo: 10,
  sopHMin7ConfirmDeviceCrew: 7,
  sopHMin1BriefingAkhirCrew: 1,
  sopHariHEksekusi: 0,
  sopHPlus1LaporanTerkirim: -3
};

type Scope = 'aktif' | 'semua';

export const SopPage: React.FC<SopPageProps> = ({ projects, onUpdateSOP, onOpenProject }) => {
  const [scope, setScope] = useState<Scope>('aktif');

  const rows = useMemo(
    () =>
      projects
        .filter(p => p.eventDate && !isCancelled(p) && !isProspect(p))
        .filter(p => scope === 'semua' || sopDoneCount(p) < SOP_STEPS.length)
        .sort((a, b) => a.eventDate.localeCompare(b.eventDate)),
    [projects, scope]
  );

  const overdueCount = rows.reduce((n, p) => n + SOP_STEPS.filter(s => isOverdue(p, s.key as string)).length, 0);

  return (
    <div className="space-y-6">
      {/* Step overview */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-zinc-200/80 bg-zinc-200/80 md:grid-cols-3 xl:grid-cols-6">
        {SOP_STEPS.map(step => {
          const done = rows.filter(p => p[step.key] === 'Done').length;
          const late = rows.filter(p => isOverdue(p, step.key as string)).length;
          return (
            <div key={step.key} className="bg-white p-4">
              <p className="font-mono text-[10px] font-semibold text-zinc-400">{step.short}</p>
              <p className="mt-1 text-sm text-zinc-900">{step.label}</p>
              <p className="mt-2 text-[11px] text-zinc-400">
                {done}/{rows.length} selesai{late > 0 && <span className="text-amber-600"> · {late} terlambat</span>}
              </p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Scope>
          layoutId="sop-scope"
          value={scope}
          onChange={setScope}
          options={[
            { value: 'aktif', label: 'Belum tuntas' },
            { value: 'semua', label: 'Semua event' }
          ]}
        />
        <p className="text-xs text-zinc-400">
          Klik status untuk berpindah: belum → proses → selesai.{overdueCount > 0 && <span className="text-amber-600"> {overdueCount} langkah melewati tenggat.</span>}
        </p>
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="Semua SOP" accent="tuntas." description="Event deal yang checklist-nya belum selesai akan muncul di sini." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-100 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                  <th className="sticky left-0 z-10 bg-white px-4 py-3 text-left">Event</th>
                  {SOP_STEPS.map(s => (
                    <th key={s.key} className="px-2 py-3 text-center" title={s.label}>
                      {s.short}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {rows.map(p => {
                  const days = daysFromToday(p.eventDate);
                  return (
                    <tr key={p.id} className="bg-white">
                      <td className="sticky left-0 z-10 bg-white px-4 py-3">
                        <button type="button" onClick={() => onOpenProject(p)} className="text-left">
                          <p className="font-medium text-zinc-900 hover:underline">{p.client}</p>
                          <p className="text-[11px] text-zinc-400">
                            {formatDateShort(p.eventDate)} · {relativeDay(days)} · {p.picTandaSapa || '—'}
                          </p>
                        </button>
                      </td>
                      {SOP_STEPS.map(s => {
                        const status = (p[s.key] as SOPStatus) || 'Pending';
                        const late = isOverdue(p, s.key as string);
                        return (
                          <td key={s.key} className="px-2 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => onUpdateSOP(p.id, s.key, nextSopStatus(status))}
                              title={`${s.label}${late ? ' — melewati tenggat' : ''}`}
                              className={`min-w-[72px] rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                                status === 'Done'
                                  ? 'bg-zinc-900 text-white'
                                  : status === 'On Progress'
                                    ? 'border border-zinc-400 bg-white text-zinc-800'
                                    : late
                                      ? 'border border-amber-300 bg-amber-50 text-amber-700'
                                      : 'border border-zinc-200 bg-white text-zinc-400 hover:border-zinc-300'
                              }`}
                            >
                              {sopLabel(status)}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

function isOverdue(p: Project, key: string): boolean {
  if (p[key as keyof Project] === 'Done') return false;
  const days = daysFromToday(p.eventDate);
  return days !== null && days < DUE_OFFSET[key];
}
