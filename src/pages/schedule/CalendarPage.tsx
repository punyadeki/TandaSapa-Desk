import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CalendarCheck, ChevronLeft, ChevronRight, Copy, MapPin, Plus, Users } from 'lucide-react';
import { MasterPaket, Project } from '../../types';
import { Badge, Card } from '../../components/ui/Card';
import { Button, IconButton } from '../../components/ui/Button';
import { useFeedback } from '../../components/ui/Feedback';
import { getCalendarSettings, getPackageDurationHours, parseProjectEventTimes } from '../../utils/calendarSync';
import { isSyncScriptAlive, useCalendarSync } from '../../features/calendar/useCalendarSync';
import { daysFromToday, dealLabel, dealTone, isCancelled, isProspect, isoToday, parseDate, relativeDay, toIsoDate } from '../../utils/status';

interface CalendarPageProps {
  projects: Project[];
  paketList: MasterPaket[];
  onOpenProject: (p: Project) => void;
  /** Opens the editor for a new project on this date (YYYY-MM-DD) */
  onNewProject: (eventDate: string) => void;
}

interface CalEvent {
  project: Project;
  start: string;
  end: string;
  /** Minutes since midnight, for overlap checks (end may pass midnight) */
  startMin: number;
  endMin: number;
  hours: number;
  prospect: boolean;
  done: boolean;
  crew: string[];
}

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MAX_CHIPS = 3;
/** Crew arrive about an hour early to set up */
const SETUP_MINUTES = 60;

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const monthKeyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const firstOfMonth = (key: string | null) => {
  const m = key?.match(/^(\d{4})-(\d{2})$/);
  const now = new Date();
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : new Date(now.getFullYear(), now.getMonth(), 1);
};

/** Team calendar built from the tracker's own projects: month grid + agenda of the selected day */
export const CalendarPage: React.FC<CalendarPageProps> = ({ projects, paketList, onOpenProject, onNewProject }) => {
  const { toast } = useFeedback();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showProspects, setShowProspects] = useState(true);
  const settings = getCalendarSettings();
  const syncStatus = useCalendarSync();

  const month = firstOfMonth(searchParams.get('bulan'));
  const monthKey = monthKeyOf(month);
  const today = isoToday();

  // Slide direction for the month transition
  const prevKey = useRef(monthKey);
  const direction = monthKey >= prevKey.current ? 1 : -1;
  useEffect(() => {
    prevKey.current = monthKey;
  }, [monthKey]);

  const goToMonth = (d: Date) => {
    const next = new URLSearchParams(searchParams);
    next.set('bulan', monthKeyOf(d));
    setSearchParams(next);
  };
  const shiftMonth = (delta: number) => goToMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1));

  // ← / → flip months, unless typing or the project editor is open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (searchParams.get('p') || el.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'ArrowLeft') shiftMonth(-1);
      if (e.key === 'ArrowRight') shiftMonth(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    projects
      .filter(p => parseDate(p.eventDate) && !isCancelled(p))
      .filter(p => showProspects || !isProspect(p))
      .forEach(p => {
        const hours = getPackageDurationHours(p.packageName, paketList, settings.defaultDurationHours || 3);
        const { startDate, endDate } = parseProjectEventTimes(p.eventDate, p.startTime, hours);
        const key = p.eventDate.slice(0, 10);
        const crew = [p.picTandaSapa, ...(p.picScans || [])].map(n => (n || '').trim()).filter(n => n && n !== '-');
        map.set(key, [
          ...(map.get(key) || []),
          {
            project: p,
            start: hm(startDate),
            end: hm(endDate),
            startMin: startDate.getHours() * 60 + startDate.getMinutes(),
            endMin: startDate.getHours() * 60 + startDate.getMinutes() + hours * 60,
            hours,
            prospect: isProspect(p),
            done: p.dealStatus === 'Completed',
            crew
          }
        ]);
      });
    map.forEach(list => list.sort((a, b) => a.start.localeCompare(b.start)));
    return map;
  }, [projects, paketList, showProspects, settings.defaultDurationHours]);

  // Month grid, Monday first, only as many weeks as the month needs
  const cells = useMemo(() => {
    const offset = (month.getDay() + 6) % 7;
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const total = Math.ceil((offset + daysInMonth) / 7) * 7;
    return Array.from({ length: total }, (_, i) => {
      const d = new Date(month.getFullYear(), month.getMonth(), 1 - offset + i);
      return { iso: toIsoDate(d), day: d.getDate(), inMonth: d.getMonth() === month.getMonth(), weekend: i % 7 >= 5 };
    });
  }, [monthKey]);

  const monthEvents = useMemo(
    () => cells.filter(c => c.inMonth).flatMap(c => eventsByDate.get(c.iso) || []),
    [cells, eventsByDate]
  );

  // Selected day: today when it is in view, otherwise the month's first event day, otherwise the 1st
  const [selected, setSelected] = useState(today);
  useEffect(() => {
    if (selected.startsWith(monthKey)) return;
    const firstEventDay = cells.find(c => c.inMonth && eventsByDate.has(c.iso))?.iso;
    setSelected(today.startsWith(monthKey) ? today : firstEventDay || `${monthKey}-01`);
  }, [monthKey]);

  const selectDay = (iso: string, inMonth: boolean) => {
    setSelected(iso);
    if (!inMonth) goToMonth(parseDate(iso)!);
  };

  const copyCrewLink = async () => {
    try {
      await navigator.clipboard.writeText(`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(settings.calendarId)}`);
      toast('Link kalender tersalin — kru bisa menambahkannya di Google Calendar HP');
    } catch {
      toast('Browser menolak akses clipboard', 'error');
    }
  };

  const deals = monthEvents.filter(e => !e.prospect).length;
  const guests = monthEvents.filter(e => !e.prospect).reduce((s, e) => s + (e.project.guestCount || 0), 0);
  const monthName = month.toLocaleDateString('id-ID', { month: 'long' });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-1">
            <IconButton icon={ChevronLeft} label="Bulan sebelumnya" onClick={() => shiftMonth(-1)} />
            <h2 className="min-w-[11ch] text-center font-serif text-3xl font-normal capitalize tracking-tight text-zinc-900 md:text-4xl">
              {monthName} <span className="italic text-zinc-400">{month.getFullYear()}</span>
            </h2>
            <IconButton icon={ChevronRight} label="Bulan berikutnya" onClick={() => shiftMonth(1)} />
            {!today.startsWith(monthKey) && (
              <Button variant="ghost" size="sm" className="ml-1" onClick={() => { setSelected(today); goToMonth(parseDate(today)!); }}>
                Hari ini
              </Button>
            )}
          </div>
          <p className="mt-1.5 pl-1 text-xs text-zinc-400">
            {monthEvents.length === 0
              ? 'Belum ada event bulan ini'
              : `${deals} event deal${monthEvents.length > deals ? ` · ${monthEvents.length - deals} prospek` : ''}${guests ? ` · ${guests.toLocaleString('id-ID')} tamu` : ''}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-500">
            <input type="checkbox" checked={showProspects} onChange={e => setShowProspects(e.target.checked)} className="rounded border-zinc-300 accent-zinc-900" />
            Tampilkan prospek
          </label>
          <SyncPill enabled={Boolean(settings.autoSync)} status={syncStatus} />
          <Button size="sm" icon={Copy} onClick={copyCrewLink}>
            Link untuk kru
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="h-fit overflow-hidden">
          <div className="grid grid-cols-7 border-b border-zinc-100">
            {WEEKDAYS.map((w, i) => (
              <div key={w} className={`py-2.5 text-center text-[10px] font-bold uppercase tracking-[0.2em] ${i >= 5 ? 'text-zinc-900' : 'text-zinc-400'}`}>
                {w}
              </div>
            ))}
          </div>
          <AnimatePresence mode="popLayout" initial={false} custom={direction}>
            <motion.div
              key={monthKey}
              custom={direction}
              variants={{
                enter: (dir: number) => ({ opacity: 0, x: dir * 24 }),
                center: { opacity: 1, x: 0 },
                exit: (dir: number) => ({ opacity: 0, x: dir * -24 })
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="grid grid-cols-7"
            >
              {cells.map((c, i) => (
                <DayCell
                  key={c.iso}
                  cell={c}
                  events={eventsByDate.get(c.iso) || []}
                  isToday={c.iso === today}
                  isSelected={c.iso === selected}
                  lastCol={i % 7 === 6}
                  onSelect={() => selectDay(c.iso, c.inMonth)}
                  onOpen={onOpenProject}
                />
              ))}
            </motion.div>
          </AnimatePresence>
        </Card>

        <DayAgenda
          date={selected}
          events={eventsByDate.get(selected) || []}
          syncedIds={syncStatus?.events}
          onOpen={onOpenProject}
          onNew={() => onNewProject(selected)}
        />
      </div>
    </div>
  );
};

const chipClass = (e: CalEvent) =>
  e.prospect
    ? 'border border-dashed border-zinc-300 bg-white text-zinc-600'
    : e.done
      ? 'bg-zinc-100 text-zinc-500'
      : 'bg-zinc-900 text-white';

const DayCell: React.FC<{
  cell: { iso: string; day: number; inMonth: boolean; weekend: boolean };
  events: CalEvent[];
  isToday: boolean;
  isSelected: boolean;
  lastCol: boolean;
  onSelect: () => void;
  onOpen: (p: Project) => void;
}> = ({ cell, events, isToday, isSelected, lastCol, onSelect, onOpen }) => (
  <div
    role="button"
    tabIndex={0}
    aria-label={`${cell.iso}, ${events.length} event`}
    aria-pressed={isSelected}
    onClick={onSelect}
    onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect())}
    className={`group relative flex min-h-[64px] cursor-pointer flex-col border-b border-zinc-100 p-1.5 text-left outline-none transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-900 md:min-h-[118px] md:p-2 ${
      lastCol ? '' : 'border-r'
    } ${cell.inMonth ? (cell.weekend ? 'bg-zinc-50/60' : 'bg-white') : 'bg-zinc-50/40'} ${isSelected ? '!bg-[#F5F5F0]' : 'hover:bg-zinc-50'}`}
  >
    {isSelected && <motion.span layoutId="calendar-selected" className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-zinc-900" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
    <span
      className={`flex h-6 w-6 items-center justify-center self-center rounded-full text-xs md:self-start ${
        isToday ? 'bg-zinc-900 font-semibold text-white' : cell.inMonth ? 'text-zinc-700' : 'text-zinc-300'
      }`}
    >
      {cell.day}
    </span>

    {/* Phones: dots */}
    {events.length > 0 && (
      <span className="mt-1.5 flex justify-center gap-0.5 md:hidden">
        {events.slice(0, 3).map(e => (
          <span key={e.project.id} className={`h-1.5 w-1.5 rounded-full ${e.prospect ? 'border border-zinc-400' : e.done ? 'bg-zinc-300' : 'bg-zinc-900'}`} />
        ))}
      </span>
    )}

    {/* Desktop: chips */}
    <span className="mt-1 hidden min-w-0 flex-col gap-1 md:flex">
      {events.slice(0, MAX_CHIPS).map(e => (
        <button
          key={e.project.id}
          type="button"
          title={`${e.start}–${e.end} · ${e.project.client} · ${e.project.venue || 'venue belum diisi'}`}
          onClick={ev => {
            ev.stopPropagation();
            onOpen(e.project);
          }}
          className={`flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[11px] leading-none transition-transform hover:-translate-y-px ${chipClass(e)}`}
        >
          <span className="shrink-0 font-mono text-[10px] opacity-70">{e.start}</span>
          <span className="truncate font-medium">{e.project.client || 'Tanpa nama'}</span>
        </button>
      ))}
      {events.length > MAX_CHIPS && <span className="px-1.5 text-[10px] font-medium text-zinc-500">+{events.length - MAX_CHIPS} lagi</span>}
    </span>
  </div>
);

const DayAgenda: React.FC<{
  date: string;
  events: CalEvent[];
  syncedIds?: Record<string, unknown>;
  onOpen: (p: Project) => void;
  onNew: () => void;
}> = ({ date, events, syncedIds, onOpen, onNew }) => {
  const d = parseDate(date)!;
  const days = daysFromToday(date);
  const weekday = d.toLocaleDateString('id-ID', { weekday: 'long' });
  const dayMonth = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long' });

  // Same person on two confirmed events whose hours (plus setup time) overlap
  const clashes = useMemo(() => {
    const confirmed = events.filter(e => !e.prospect);
    const names = new Set<string>();
    confirmed.forEach((a, i) =>
      confirmed.slice(i + 1).forEach(b => {
        if (a.startMin - SETUP_MINUTES < b.endMin && b.startMin - SETUP_MINUTES < a.endMin) {
          a.crew.filter(n => b.crew.includes(n)).forEach(n => names.add(n));
        }
      })
    );
    return Array.from(names);
  }, [events]);

  return (
    <Card className="h-fit lg:sticky lg:top-24">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={date} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
          <div className="border-b border-zinc-100 px-5 py-4">
            <p className="eyebrow mb-1.5">{relativeDay(days)}</p>
            <h3 className="font-serif text-2xl font-normal capitalize text-zinc-900">
              {weekday}, <span className="italic text-zinc-400">{dayMonth}</span>
            </h3>
          </div>

          <div className="space-y-2.5 p-4">
            {clashes.length > 0 && (
              <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-800">
                <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
                Jadwal bentrok (termasuk 1 jam persiapan): {clashes.join(', ')}
              </p>
            )}

            {events.length === 0 ? (
              <div className="px-1 py-6 text-center">
                <p className="text-sm font-light text-zinc-500">Tidak ada event di tanggal ini.</p>
                <Button variant="primary" size="sm" icon={Plus} className="mt-4" onClick={onNew}>
                  Buat project
                </Button>
              </div>
            ) : (
              <>
                {events.map(e => (
                  <AgendaItem key={e.project.id} event={e} synced={Boolean(syncedIds?.[e.project.id])} onOpen={() => onOpen(e.project)} />
                ))}
                <button
                  type="button"
                  onClick={onNew}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-200 py-2.5 text-xs font-medium text-zinc-500 transition-colors hover:border-zinc-400 hover:text-zinc-900"
                >
                  <Plus className="h-3.5 w-3.5" /> Project lain di tanggal ini
                </button>
              </>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </Card>
  );
};

const AgendaItem: React.FC<{ event: CalEvent; synced: boolean; onOpen: () => void }> = ({ event: e, synced, onOpen }) => {
  const p = e.project;
  const crew = e.crew.filter(n => n !== p.picTandaSapa);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group w-full rounded-xl border p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-lg hover:shadow-zinc-900/5 ${
        e.prospect ? 'border-dashed border-zinc-300' : 'border-zinc-200/80'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-zinc-500">
          {e.start} – {e.end} · {e.hours} jam
        </span>
        {synced && (
          <span title="Sudah ada di Google Calendar tim">
            <CalendarCheck className="h-3.5 w-3.5 text-emerald-600" />
          </span>
        )}
      </div>
      <p className="mt-1.5 truncate font-medium text-zinc-900">{p.client || 'Tanpa nama'}</p>
      <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-zinc-500">
        <MapPin className="h-3 w-3 shrink-0" />
        {p.venue || 'Venue belum diisi'}
      </p>
      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500">
        <Users className="h-3 w-3 shrink-0" />
        {p.guestCount || 0} tamu · {p.packageName}
      </p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <Badge tone={dealTone(p.dealStatus)}>{dealLabel(p.dealStatus)}</Badge>
        <span className="truncate text-[10px] text-zinc-400">
          PIC {p.picTandaSapa || '—'}
          {crew.length > 0 && ` · ${crew.length} kru`}
        </span>
      </div>
    </button>
  );
};

const SyncPill: React.FC<{ enabled: boolean; status: ReturnType<typeof useCalendarSync> }> = ({ enabled, status }) => {
  const healthy = enabled && isSyncScriptAlive(status) && status?.state !== 'error';
  const label = !enabled ? 'Sinkron Google Calendar mati' : healthy ? 'Tersinkron ke Google Calendar' : 'Sinkron bermasalah';
  return (
    <Link
      to="/pengaturan/kalender"
      title="Pengaturan sinkron kalender"
      className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-600 transition-colors hover:border-zinc-400 hover:text-zinc-900"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${healthy ? 'bg-emerald-500' : enabled ? 'bg-amber-500' : 'bg-zinc-300'}`} />
      {label}
    </Link>
  );
};
