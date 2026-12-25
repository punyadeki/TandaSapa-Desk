import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CalendarDays, CalendarPlus, Download, MapPin, Users } from 'lucide-react';
import { Project } from '../../types';
import { Badge, Card, EmptyState, Segmented } from '../../components/ui/Card';
import { Button, IconButton } from '../../components/ui/Button';
import { downloadAllIcs, downloadSingleIcs, getCalendarSettings, getPackageDurationHours, openGoogleCalendar } from '../../utils/calendarSync';
import { formatCurrencyIDR } from '../../utils/formatters';
import { SOP_STEPS, daysFromToday, dealLabel, dealTone, isCancelled, isProspect, parseDate, relativeDay, sopDoneCount } from '../../utils/status';

interface TimelinePageProps {
  projects: Project[];
  onOpenProject: (p: Project) => void;
}

type Range = 'upcoming' | 'past' | 'all';

export const TimelinePage: React.FC<TimelinePageProps> = ({ projects, onOpenProject }) => {
  const [range, setRange] = useState<Range>('upcoming');
  const [showProspects, setShowProspects] = useState(true);

  const groups = useMemo(() => {
    const list = projects
      .filter(p => p.eventDate && !isCancelled(p))
      .filter(p => showProspects || !isProspect(p))
      .filter(p => {
        const d = daysFromToday(p.eventDate) ?? 0;
        return range === 'all' ? true : range === 'upcoming' ? d >= 0 : d < 0;
      })
      .sort((a, b) => (range === 'past' ? b.eventDate.localeCompare(a.eventDate) : a.eventDate.localeCompare(b.eventDate)));

    const map = new Map<string, Project[]>();
    list.forEach(p => {
      const key = p.eventDate.slice(0, 7);
      map.set(key, [...(map.get(key) || []), p]);
    });
    return Array.from(map.entries()).map(([key, items]) => ({
      key,
      label: parseDate(`${key}-01`)!.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }),
      items,
      value: items.filter(p => !isProspect(p)).reduce((s, p) => s + (p.totalFinal || 0), 0)
    }));
  }, [projects, range, showProspects]);

  const exportable = projects.filter(p => p.eventDate && !isCancelled(p) && !isProspect(p));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented<Range>
            layoutId="timeline-range"
            value={range}
            onChange={setRange}
            options={[
              { value: 'upcoming', label: 'Mendatang' },
              { value: 'past', label: 'Sudah lewat' },
              { value: 'all', label: 'Semua' }
            ]}
          />
          <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-500">
            <input type="checkbox" checked={showProspects} onChange={e => setShowProspects(e.target.checked)} className="rounded border-zinc-300 accent-zinc-900" />
            Tampilkan prospek
          </label>
        </div>
        <Button icon={Download} disabled={exportable.length === 0} onClick={() => downloadAllIcs(exportable)}>
          Ekspor semua (.ics)
        </Button>
      </div>

      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title={range === 'past' ? 'Belum ada event' : 'Belum ada jadwal'}
            accent={range === 'past' ? 'yang lewat.' : 'mendatang.'}
            description="Event muncul di sini setelah tanggal acara diisi di project."
          />
        </Card>
      ) : (
        <div className="space-y-10">
          {groups.map(g => (
            <section key={g.key}>
              <div className="mb-3 flex items-baseline justify-between border-b border-zinc-200 pb-2">
                <h2 className="font-serif text-2xl font-normal capitalize text-zinc-900">{g.label}</h2>
                <p className="text-xs text-zinc-400">
                  {g.items.length} event{g.value > 0 ? ` · ${formatCurrencyIDR(g.value)}` : ''}
                </p>
              </div>
              <motion.ul initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.04 } } }} className="space-y-2">
                {g.items.map(p => (
                  <motion.li key={p.id} variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}>
                    <EventRow project={p} onOpen={() => onOpenProject(p)} />
                  </motion.li>
                ))}
              </motion.ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

const EventRow: React.FC<{ project: Project; onOpen: () => void }> = ({ project: p, onOpen }) => {
  const date = parseDate(p.eventDate)!;
  const days = daysFromToday(p.eventDate);
  const sop = sopDoneCount(p);
  const prospect = isProspect(p);
  return (
    <div
      onClick={onOpen}
      className={`group flex cursor-pointer items-stretch gap-4 rounded-2xl border bg-white p-4 transition-all hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-lg hover:shadow-zinc-900/5 md:gap-5 md:p-5 ${
        prospect ? 'border-dashed border-zinc-300' : 'border-zinc-200/80'
      }`}
    >
      <div className="flex w-14 shrink-0 flex-col items-center justify-center border-r border-zinc-100 pr-4 md:pr-5">
        <span className="font-serif text-3xl leading-none text-zinc-900">{date.getDate()}</span>
        <span className="eyebrow mt-1.5 !text-[9px]">{date.toLocaleDateString('id-ID', { weekday: 'short' })}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-medium text-zinc-900">{p.client}</p>
          <Badge tone={dealTone(p.dealStatus)}>{dealLabel(p.dealStatus)}</Badge>
          {days !== null && days >= 0 && days <= 14 && <Badge tone="dark">{relativeDay(days)}</Badge>}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
          {p.startTime && (
            <span className="font-mono">
              {p.startTime} · {getPackageDurationHours(p.packageName)} jam
            </span>
          )}
          <span className="flex items-center gap-1">
            <MapPin className="h-3 w-3" />
            {p.venue || 'Venue belum diisi'}
          </span>
          <span className="flex items-center gap-1">
            <Users className="h-3 w-3" />
            {p.guestCount || 0} tamu · {p.packageName}
          </span>
          {p.weddingOrganizer && <span>WO {p.weddingOrganizer}</span>}
        </p>
        <div className="mt-3 flex items-center gap-3">
          <div className="flex gap-1">
            {SOP_STEPS.map(s => (
              <span key={s.key} title={s.label} className={`h-1 w-5 rounded-full ${p[s.key] === 'Done' ? 'bg-zinc-900' : p[s.key] === 'On Progress' ? 'bg-zinc-400' : 'bg-zinc-200'}`} />
            ))}
          </div>
          <span className="font-mono text-[10px] text-zinc-400">SOP {sop}/6</span>
          <span className="text-[10px] text-zinc-400">PIC {p.picTandaSapa || '—'}</span>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end justify-between gap-2" onClick={e => e.stopPropagation()}>
        <span className="hidden font-mono text-xs text-zinc-700 sm:block">{formatCurrencyIDR(p.totalFinal)}</span>
        <div className="flex">
          {!getCalendarSettings().autoSync && <IconButton icon={CalendarPlus} label="Tambah ke Google Calendar" onClick={() => openGoogleCalendar(p, getCalendarSettings())} />}
          <IconButton icon={Download} label="Unduh .ics" onClick={() => downloadSingleIcs(p)} />
        </div>
      </div>
    </div>
  );
};
