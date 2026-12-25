import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ImagePlus, Search, Undo2, Users, Wallet } from 'lucide-react';
import { LogPengeluaranOps, MasterCrewRate, MasterPaket, PaidByPerson, Project } from '../../types';
import { Badge, Card, EmptyState, Segmented, SplitBar, Stat, StatGrid } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useFeedback } from '../../components/ui/Feedback';
import { CrewSlot, cancelPayment, getCrewSlots, honorSourceId, recordPayments } from '../../features/crew/crewSlots';
import { PAID_BY, isPersonalPayer } from '../../features/expenses/expenseMeta';
import { readImageFile } from '../../utils/image';
import { formatDateShort, isCancelled, isProspect, isoToday, parseDate } from '../../utils/status';
import { rp } from './financeShared';

interface CrewPayPageProps {
  projects: Project[];
  expenses: LogPengeluaranOps[];
  paketList: MasterPaket[];
  crewRates: MasterCrewRate[];
  onUpdateProject: (id: string, patch: Partial<Project>) => void;
  onAddExpense: (expense: Omit<LogPengeluaranOps, 'id'>) => void;
  onDeleteExpense: (id: string) => void;
}

type Scope = 'unpaid' | 'paid' | 'all';

interface PayRequest {
  project: Project;
  slots: CrewSlot[];
  slotIds: string[];
}

export const CrewPayPage: React.FC<CrewPayPageProps> = ({ projects, expenses, paketList, crewRates, onUpdateProject, onAddExpense, onDeleteExpense }) => {
  const { toast, confirm } = useFeedback();
  const [scope, setScope] = useState<Scope>('unpaid');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [request, setRequest] = useState<PayRequest | null>(null);

  const events = useMemo(
    () =>
      projects
        .filter(p => p.eventDate && !isCancelled(p) && !isProspect(p))
        .map(p => {
          const slots = getCrewSlots(p, paketList, crewRates);
          const total = slots.reduce((s, x) => s + x.total, 0);
          const paid = slots.filter(x => x.paid).reduce((s, x) => s + x.total, 0);
          return { project: p, slots, total, paid, unpaid: total - paid, past: p.eventDate <= isoToday() };
        })
        .filter(e => e.total > 0)
        .sort((a, b) => b.project.eventDate.localeCompare(a.project.eventDate)),
    [projects, paketList, crewRates]
  );

  const visible = events
    .filter(e => (scope === 'all' ? true : scope === 'paid' ? e.unpaid === 0 : e.unpaid > 0))
    .filter(e => {
      if (!query) return true;
      const q = query.toLowerCase();
      return e.project.client.toLowerCase().includes(q) || e.slots.some(s => s.person.toLowerCase().includes(q));
    });

  const owedNow = events.filter(e => e.past).reduce((s, e) => s + e.unpaid, 0);
  const upcoming = events.filter(e => !e.past).reduce((s, e) => s + e.unpaid, 0);
  const paidYear = events.filter(e => e.project.eventDate.startsWith(String(new Date().getFullYear()))).reduce((s, e) => s + e.paid, 0);

  // Who is owed what across all past events — useful before a payout run
  const perPerson = useMemo(() => {
    const map = new Map<string, number>();
    events
      .filter(e => e.past)
      .forEach(e => e.slots.filter(s => !s.paid).forEach(s => map.set(s.person, (map.get(s.person) || 0) + s.total)));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [events]);

  const undo = async (project: Project, slots: CrewSlot[], slot: CrewSlot) => {
    const ok = await confirm({ title: `Batalkan pembayaran ${slot.person}?`, message: 'Status kembali belum dibayar dan catatan pengeluarannya ikut dihapus.', confirmLabel: 'Batalkan pembayaran', danger: true });
    if (!ok) return;
    onUpdateProject(project.id, cancelPayment(project, slots, slot.id));
    expenses.filter(e => e.sourceId === honorSourceId(project.id, slot.id)).forEach(e => onDeleteExpense(e.id));
    toast('Pembayaran dibatalkan');
  };

  return (
    <div className="space-y-6">
      <StatGrid columns={3}>
        <Stat label="Harus dibayar" value={rp(owedNow)} hint="Honor event yang sudah lewat" tone={owedNow > 0 ? 'negative' : 'default'} />
        <Stat label="Akan datang" value={rp(upcoming)} hint="Event yang belum berlangsung" />
        <Stat label={`Sudah dibayar ${new Date().getFullYear()}`} value={rp(paidYear)} />
      </StatGrid>

      {perPerson.length > 0 && (
        <Card className="p-5">
          <p className="eyebrow mb-3">Belum dibayar per orang</p>
          <div className="flex flex-wrap gap-2">
            {perPerson.map(([name, amount]) => (
              <span key={name} className="flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs">
                <span className="text-zinc-700">{name}</span>
                <span className="font-mono text-zinc-900">{rp(amount)}</span>
              </span>
            ))}
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Scope>
          layoutId="crew-scope"
          value={scope}
          onChange={setScope}
          options={[
            { value: 'unpaid', label: 'Belum lunas' },
            { value: 'paid', label: 'Lunas' },
            { value: 'all', label: 'Semua' }
          ]}
        />
        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-zinc-400" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari event atau kru…" className="w-56 rounded-full border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-zinc-900" />
        </label>
      </div>

      {visible.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title={scope === 'unpaid' ? 'Semua honor' : 'Belum ada'} accent={scope === 'unpaid' ? 'sudah dibayar.' : 'data.'} description="Honor dihitung otomatis dari paket & tim yang ditugaskan di setiap event." />
        </Card>
      ) : (
        <div className="space-y-2">
          {visible.map(({ project: p, slots, total, paid, unpaid, past }) => {
            const open = openId === p.id;
            const date = parseDate(p.eventDate)!;
            return (
              <Card key={p.id} className="overflow-hidden">
                <button type="button" onClick={() => setOpenId(open ? null : p.id)} className="flex w-full items-center gap-4 p-4 text-left md:p-5" aria-expanded={open}>
                  <div className="w-12 shrink-0 text-center">
                    <p className="font-serif text-2xl leading-none text-zinc-900">{date.getDate()}</p>
                    <p className="eyebrow mt-1 !text-[9px]">{date.toLocaleDateString('id-ID', { month: 'short' })}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium text-zinc-900">{p.client}</p>
                      {unpaid === 0 ? <Badge tone="positive">Lunas</Badge> : past ? <Badge tone="warning">Belum dibayar</Badge> : <Badge tone="outline">Akan datang</Badge>}
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="w-40">
                        <SplitBar total={total} parts={[{ label: 'Dibayar', value: paid, className: 'bg-zinc-900' }]} />
                      </div>
                      <span className="text-[11px] text-zinc-400">
                        {slots.filter(s => s.paid).length}/{slots.length} orang
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-sm text-zinc-900">{rp(total)}</p>
                    {unpaid > 0 && <p className="font-mono text-[11px] text-amber-600">sisa {rp(unpaid)}</p>}
                  </div>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                      <div className="border-t border-zinc-100">
                        <ul className="divide-y divide-zinc-100">
                          {slots.map(s => (
                            <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3 md:px-6">
                              <div className="min-w-0 flex-1">
                                <p className="text-sm text-zinc-900">{s.person}</p>
                                <p className="text-[11px] text-zinc-400">
                                  {s.role}
                                  {s.overtimeFee > 0 && ` · lembur ${rp(s.overtimeFee)}`}
                                  {s.payment?.paidDate && ` · dibayar ${formatDateShort(s.payment.paidDate)}${s.payment.paidBy ? ` dari ${s.payment.paidBy}` : ''}`}
                                </p>
                              </div>
                              <span className="font-mono text-xs text-zinc-900">{rp(s.total)}</span>
                              {s.paid ? (
                                <div className="flex items-center gap-1">
                                  {s.payment?.proof?.startsWith('data:image') && (
                                    <a href={s.payment.proof} target="_blank" rel="noreferrer" className="rounded-full px-2.5 py-1 text-[11px] text-zinc-500 hover:bg-zinc-100">
                                      Bukti
                                    </a>
                                  )}
                                  <Badge tone="positive">Dibayar</Badge>
                                  <button type="button" onClick={() => undo(p, slots, s)} className="rounded-full p-1.5 text-zinc-300 hover:bg-zinc-100 hover:text-zinc-700" title="Batalkan pembayaran" aria-label={`Batalkan pembayaran ${s.person}`}>
                                    <Undo2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <Button size="sm" onClick={() => setRequest({ project: p, slots, slotIds: [s.id] })} aria-label={`Bayar ${s.person} (${s.role})`}>
                                  Bayar
                                </Button>
                              )}
                            </li>
                          ))}
                        </ul>
                        {unpaid > 0 && (
                          <div className="flex justify-end border-t border-zinc-100 bg-canvas/60 px-5 py-3">
                            <Button variant="primary" size="sm" icon={Wallet} onClick={() => setRequest({ project: p, slots, slotIds: slots.filter(s => !s.paid).map(s => s.id) })}>
                              Bayar semua sisa · {rp(unpaid)}
                            </Button>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </Card>
            );
          })}
        </div>
      )}

      <PaymentModal
        request={request}
        onClose={() => setRequest(null)}
        onConfirm={info => {
          if (!request) return;
          const { project, slots, slotIds } = request;
          onUpdateProject(project.id, recordPayments(project, slots, slotIds, info));
          slotIds.forEach(id => {
            const s = slots.find(x => x.id === id)!;
            onAddExpense({
              tanggal: info.date,
              deskripsi: `Honor ${s.person} · ${s.role}`,
              kategori: 'Honor / Fee PIC',
              nominal: s.total,
              dibayarOleh: info.paidBy,
              status: isPersonalPayer(info.paidBy) ? 'Talangan - Belum Diganti' : 'Lunas',
              noBukti: info.reference,
              bulan: info.date.slice(0, 7),
              tahun: Number(info.date.slice(0, 4)),
              notes: info.notes,
              allocationType: 'PROJECT',
              projectId: project.id,
              projectName: project.client,
              buktiTransfer: info.proof,
              isAutoGenerated: true,
              sourceId: honorSourceId(project.id, id)
            });
          });
          toast(slotIds.length > 1 ? `Honor ${slotIds.length} orang dibayar · tercatat di pengeluaran` : 'Honor dibayar · tercatat di pengeluaran');
          setRequest(null);
        }}
      />
    </div>
  );
};

const PaymentModal: React.FC<{
  request: PayRequest | null;
  onClose: () => void;
  onConfirm: (info: { date: string; paidBy: PaidByPerson; reference?: string; proof?: string; notes?: string }) => void;
}> = ({ request, onClose, onConfirm }) => {
  const [date, setDate] = useState(isoToday());
  const [paidBy, setPaidBy] = useState<PaidByPerson>('Kas Kantor');
  const [reference, setReference] = useState('');
  const [proof, setProof] = useState<string | undefined>();
  const [notes, setNotes] = useState('');

  React.useEffect(() => {
    if (!request) return;
    setDate(isoToday());
    setPaidBy('Kas Kantor');
    setReference('');
    setProof(undefined);
    setNotes('');
  }, [request]);

  const chosen = request ? request.slots.filter(s => request.slotIds.includes(s.id)) : [];
  const amount = chosen.reduce((s, x) => s + x.total, 0);

  return (
    <Modal
      open={!!request}
      onClose={onClose}
      size="sm"
      title="Bayar"
      accent="honor"
      description={request ? `${request.project.client} · ${chosen.map(c => c.person).join(', ')}` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" onClick={() => onConfirm({ date, paidBy, reference: reference || undefined, proof, notes: notes || undefined })}>
            Bayar {rp(amount)}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tanggal">{id => <Input id={id} type="date" value={date} onChange={e => setDate(e.target.value)} />}</Field>
          <Field label="Dibayar dari" hint={isPersonalPayer(paidBy) ? 'Tercatat sebagai talangan' : undefined}>
            {id => (
              <Select id={id} value={paidBy} onChange={e => setPaidBy(e.target.value as PaidByPerson)}>
                {PAID_BY.map(p => (
                  <option key={p}>{p}</option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Field label="No. referensi transfer">{id => <Input id={id} value={reference} onChange={e => setReference(e.target.value)} placeholder="Opsional" />}</Field>
        <Field label="Bukti transfer">
          {() => (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-zinc-300 px-3 py-2.5 text-xs text-zinc-500 hover:border-zinc-400">
              {proof ? <img src={proof} alt="" className="h-8 w-8 rounded object-cover" /> : <ImagePlus className="h-4 w-4" />}
              {proof ? 'Ganti foto' : 'Upload foto (opsional)'}
              <input type="file" accept="image/*" className="sr-only" onChange={async e => e.target.files?.[0] && setProof(await readImageFile(e.target.files[0], 1000, 'image/jpeg'))} />
            </label>
          )}
        </Field>
        <Field label="Catatan">{id => <Textarea id={id} rows={2} value={notes} onChange={e => setNotes(e.target.value)} />}</Field>
      </div>
    </Modal>
  );
};
