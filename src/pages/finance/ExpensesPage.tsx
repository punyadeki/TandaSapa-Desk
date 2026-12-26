import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, ImagePlus, Pencil, Plus, Receipt, Repeat, Search, Trash2 } from 'lucide-react';
import { ExpenseCategory, LogPengeluaranOps, MasterBahanDanSubs, PaidByPerson, Project } from '../../types';
import { Badge, Card, CardHeader, EmptyState, Segmented, Stat, StatGrid } from '../../components/ui/Card';
import { Button, IconButton } from '../../components/ui/Button';
import { Field, Input, MoneyInput, Select, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useFeedback } from '../../components/ui/Feedback';
import { EXPENSE_CATEGORIES, PAID_BY, isPersonalPayer, monthLabel, suggestCategory } from '../../features/expenses/expenseMeta';
import { getCrewSlots } from '../../features/crew/crewSlots';
import { readImageFile } from '../../utils/image';
import { formatDateShort, isCancelled, isProspect, isoToday } from '../../utils/status';
import { rp } from './financeShared';

interface ExpensesPageProps {
  expenses: LogPengeluaranOps[];
  projects: Project[];
  fixedCosts: MasterBahanDanSubs[];
  onAdd: (expense: Omit<LogPengeluaranOps, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<LogPengeluaranOps>) => void;
  onDelete: (id: string) => void;
}

type Scope = 'all' | 'PROJECT' | 'OVERHEAD';

const thisMonth = () => isoToday().slice(0, 7);

/** Nominal sekali bayar: setahun penuh untuk biaya tahunan */
const billOf = (b: MasterBahanDanSubs) => (b.siklusPembayaran === 'Tahunan' ? b.biayaPerTahun : b.biayaPerBulan);

export const ExpensesPage: React.FC<ExpensesPageProps> = ({ expenses, projects, fixedCosts, onAdd, onUpdate, onDelete }) => {
  const { toast, confirm } = useFeedback();
  const [searchParams] = useSearchParams();
  // ?bulan=2026-09 (or "all") opens a specific month, e.g. from a ledger row on Rekening
  const [month, setMonth] = useState(() => {
    const requested = searchParams.get('bulan') || '';
    return requested === 'all' || /^\d{4}-\d{2}$/.test(requested) ? requested : thisMonth();
  });
  const [scope, setScope] = useState<Scope>('all');
  const [category, setCategory] = useState<string>('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<LogPengeluaranOps | 'new' | null>(null);

  const months = useMemo(() => {
    const set = new Set<string>([thisMonth(), month, ...expenses.map(e => (e.tanggal || '').slice(0, 7))].filter(m => /^\d{4}-\d{2}$/.test(m)));
    return Array.from(set).sort().reverse();
  }, [expenses, month]);
  const countByMonth = useMemo(() => {
    const counts = new Map<string, number>();
    expenses.forEach(e => {
      const m = (e.tanggal || '').slice(0, 7);
      counts.set(m, (counts.get(m) || 0) + 1);
    });
    return counts;
  }, [expenses]);

  const inMonth = (e: LogPengeluaranOps) => month === 'all' || (e.tanggal || '').startsWith(month);
  const list = useMemo(
    () =>
      expenses
        .filter(inMonth)
        .filter(e => scope === 'all' || (scope === 'PROJECT' ? e.allocationType === 'PROJECT' : !e.allocationType || e.allocationType === 'OVERHEAD'))
        .filter(e => !category || e.kategori === category)
        .filter(e => {
          if (!query) return true;
          const q = query.toLowerCase();
          return [e.deskripsi, e.projectName, e.noBukti, e.notes].some(v => (v || '').toLowerCase().includes(q));
        })
        .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || '')),
    [expenses, month, scope, category, query]
  );

  const projectById = useMemo(() => new Map(projects.map(p => [p.id, p])), [projects]);
  /** Why an event expense can't be carried by that event's HPP — it then counts as overhead (same rule as the reports) */
  const unbookedReason = (e: LogPengeluaranOps) => {
    if (e.allocationType !== 'PROJECT') return null;
    const p = e.projectId ? projectById.get(e.projectId) : undefined;
    if (!p) return 'Project sudah dihapus';
    if (isCancelled(p)) return 'Project batal';
    if (isProspect(p)) return 'Project belum deal';
    return null;
  };

  const monthItems = expenses.filter(inMonth);
  // Kas keluar menurut tanggal uang bergerak; overhead menurut tanggal biayanya, termasuk talangan yang belum diganti
  const kasKeluar = expenses
    .filter(e => e.status === 'Lunas' && (month === 'all' || (e.tanggalDiganti || e.tanggal || '').startsWith(month)))
    .reduce((s, e) => s + e.nominal, 0);
  const overhead = monthItems.filter(e => !e.allocationType || e.allocationType === 'OVERHEAD' || unbookedReason(e)).reduce((s, e) => s + e.nominal, 0);
  const owed = expenses.filter(e => e.status === 'Talangan - Belum Diganti');
  const owedBy = (who: PaidByPerson) => owed.filter(e => e.dibayarOleh === who).reduce((s, e) => s + e.nominal, 0);
  const owedTotal = owed.reduce((s, e) => s + e.nominal, 0);
  // Same slots as Keuangan → Honor kru, so partly paid events only count what is still owed
  const crewUnpaid = useMemo(
    () =>
      projects
        .filter(p => p.eventDate && p.eventDate <= isoToday() && !isCancelled(p) && !isProspect(p))
        .reduce((s, p) => s + getCrewSlots(p).reduce((t, x) => t + (x.paid ? 0 : x.total), 0), 0),
    [projects]
  );

  // Recurring costs from Master Data not yet recorded for the selected month
  const pendingFixed =
    month === 'all'
      ? []
      : fixedCosts.filter(
          b =>
            billOf(b) > 0 &&
            b.siklusPembayaran !== 'Per Event' &&
            b.autoSyncToLogOps !== false &&
            !expenses.some(e => (e.tanggal || '').startsWith(b.siklusPembayaran === 'Tahunan' ? month.slice(0, 4) : month) && (e.sourceId === b.id || (e.allocationType !== 'PROJECT' && (e.deskripsi || '').includes(b.item))))
        );

  const recordFixed = (items: MasterBahanDanSubs[]) => {
    items.forEach(b =>
      onAdd({
        tanggal: `${month}-01`,
        deskripsi: b.item,
        kategori: b.kategori || (b.tipe === 'Biaya Langganan / Software' ? 'Software & Server Cloud' : 'Operasional Venue'),
        nominal: billOf(b),
        dibayarOleh: 'Kas Kantor',
        status: 'Lunas',
        bulan: month,
        tahun: Number(month.slice(0, 4)),
        notes: b.keterangan,
        allocationType: 'OVERHEAD',
        sourceId: b.id
      })
    );
    toast(items.length === 1 ? `${items[0].item} dicatat` : `${items.length} biaya rutin dicatat untuk ${monthLabel(month)}`);
  };

  const otherMonths = month === 'all' ? 0 : expenses.length - monthItems.length;

  const talanganButton = (e: LogPengeluaranOps) => (
    <button
      type="button"
      onClick={() => {
        onUpdate(e.id, { status: 'Lunas' });
        toast(`Talangan ${e.dibayarOleh} ditandai sudah diganti`);
      }}
      className="mt-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 hover:bg-amber-100"
      title="Klik bila sudah diganti dari kas kantor"
    >
      Talangan · tandai diganti
    </button>
  );

  const remove = async (e: LogPengeluaranOps) => {
    const ok = await confirm({ title: 'Hapus pengeluaran?', message: `${e.deskripsi} · ${rp(e.nominal)}`, confirmLabel: 'Hapus', danger: true });
    if (ok) {
      onDelete(e.id);
      toast('Pengeluaran dihapus');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={month} onChange={e => setMonth(e.target.value)} className="!w-auto !rounded-full !py-2 !text-xs" aria-label="Bulan">
            <option value="all">Semua bulan · {expenses.length}</option>
            {months.map(m => (
              <option key={m} value={m}>
                {monthLabel(m)} · {countByMonth.get(m) || 0}
              </option>
            ))}
          </Select>
          <Segmented<Scope>
            layoutId="exp-scope"
            size="sm"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'all', label: 'Semua' },
              { value: 'PROJECT', label: 'Biaya event' },
              { value: 'OVERHEAD', label: 'Overhead' }
            ]}
          />
          <Select value={category} onChange={e => setCategory(e.target.value)} className="!w-auto !rounded-full !py-2 !text-xs" aria-label="Kategori">
            <option value="">Semua kategori</option>
            {EXPENSE_CATEGORIES.map(c => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </div>
        <div className="flex gap-2">
          <label className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-zinc-400" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Cari pengeluaran…"
              className="w-48 rounded-full border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-zinc-900"
            />
          </label>
          <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
            Catat
          </Button>
        </div>
      </div>

      <StatGrid columns={4}>
        <Stat label="Kas keluar" value={rp(kasKeluar)} hint={month === 'all' ? 'Semua bulan · lunas' : `${monthLabel(month)} · lunas`} />
        <Stat label="Overhead kantor" value={rp(overhead)} hint="Termasuk talangan yang belum diganti" />
        <Stat label="Talangan belum diganti" value={rp(owedTotal)} hint={owedTotal ? `Deki ${rp(owedBy('Deki'))} · Yoghi ${rp(owedBy('Yoghi'))}` : 'Tidak ada'} tone={owedTotal ? 'negative' : 'default'} />
        <Stat label="Honor kru belum dibayar" value={rp(crewUnpaid)} hint="Event yang sudah lewat" tone={crewUnpaid ? 'negative' : 'default'} />
      </StatGrid>

      {pendingFixed.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader
            title="Biaya rutin"
            accent={`${monthLabel(month)}`}
            description="Belum dicatat bulan ini. Catat saat sudah dibayar supaya laporan akurat."
            actions={
              <Button size="sm" icon={Repeat} onClick={() => recordFixed(pendingFixed)}>
                Catat semua ({rp(pendingFixed.reduce((s, b) => s + billOf(b), 0))})
              </Button>
            }
          />
          <ul className="divide-y divide-zinc-100">
            {pendingFixed.map(b => (
              <li key={b.id} className="flex items-center justify-between gap-4 px-5 py-3 md:px-6">
                <div className="min-w-0">
                  <p className="truncate text-sm text-zinc-800">{b.item}</p>
                  <p className="text-[11px] text-zinc-400">{b.siklusPembayaran === 'Tahunan' ? 'Tahunan · cukup dicatat sekali setahun' : b.tanggalRenewal || 'Bulanan'}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-zinc-900">{rp(billOf(b))}</span>
                  <Button size="sm" icon={Check} onClick={() => recordFixed([b])} aria-label={`Catat ${b.item}`}>
                    Catat
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="overflow-hidden">
        {list.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="Belum ada"
            accent="pengeluaran."
            description={
              query || category || scope !== 'all'
                ? 'Tidak ada yang cocok dengan filter.'
                : otherMonths > 0
                  ? `Tidak ada pengeluaran di ${monthLabel(month)} — ada ${otherMonths} di bulan lain.`
                  : 'Catat setiap uang keluar — biaya event, honor, atau overhead kantor.'
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {otherMonths > 0 && <Button onClick={() => setMonth('all')}>Lihat semua bulan</Button>}
                <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
                  Catat pengeluaran
                </Button>
              </div>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm md:min-w-[760px]">
              <thead>
                <tr className="border-b border-zinc-100 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                  <th className="hidden px-5 py-3 text-left md:table-cell">Tanggal</th>
                  <th className="px-5 py-3 text-left md:px-3">Keterangan</th>
                  <th className="hidden px-3 py-3 text-left md:table-cell">Dibayar</th>
                  <th className="px-3 py-3 text-right">Nominal</th>
                  <th className="w-20 px-2 py-3 md:w-24 md:px-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {list.map(e => (
                  <tr key={e.id} className="bg-white">
                    <td className="hidden whitespace-nowrap px-5 py-3 text-xs text-zinc-500 md:table-cell">{formatDateShort(e.tanggal)}</td>
                    <td className="px-5 py-3 md:px-3">
                      <p className="text-sm text-zinc-900">{e.deskripsi}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-500 md:hidden">
                        {formatDateShort(e.tanggal)} · {e.dibayarOleh}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                        <span>{e.kategori}</span>
                        <span>·</span>
                        <span>{e.allocationType === 'PROJECT' ? `Event ${e.projectName || ''}` : e.allocationType === 'STOCK' ? 'Stok & saldo WA' : e.allocationType === 'ASET' ? 'Alat' : 'Overhead'}</span>
                        {unbookedReason(e) && (
                          <Badge tone="warning" className="max-w-full !shrink !whitespace-normal">
                            {unbookedReason(e)} · dihitung overhead
                          </Badge>
                        )}
                        {e.sourceId && <Badge tone="outline">Rutin</Badge>}
                        {e.buktiTransfer?.startsWith('data:image') && (
                          <a href={e.buktiTransfer} target="_blank" rel="noreferrer" className="underline hover:text-zinc-900" onClick={ev => ev.stopPropagation()}>
                            bukti
                          </a>
                        )}
                      </p>
                      {e.status === 'Talangan - Belum Diganti' && <div className="md:hidden">{talanganButton(e)}</div>}
                    </td>
                    <td className="hidden px-3 py-3 md:table-cell">
                      <p className="text-xs text-zinc-700">{e.dibayarOleh}</p>
                      {e.status === 'Talangan - Belum Diganti' && talanganButton(e)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs text-zinc-900">{rp(e.nominal)}</td>
                    <td className="px-2 py-3 text-right md:px-3">
                      <div className="flex justify-end">
                        <IconButton icon={Pencil} label={`Ubah ${e.deskripsi}`} onClick={() => setEditing(e)} />
                        <IconButton icon={Trash2} label={`Hapus ${e.deskripsi}`} tone="danger" onClick={() => remove(e)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-zinc-200 bg-canvas/70 text-sm font-semibold text-zinc-900">
                  <td className="hidden px-5 py-3 md:table-cell" colSpan={3}>
                    {list.length} transaksi
                  </td>
                  <td className="px-5 py-3 md:hidden">{list.length} transaksi</td>
                  <td className="px-3 py-3 text-right font-mono text-xs">{rp(list.reduce((s, e) => s + e.nominal, 0))}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      <ExpenseForm
        open={editing !== null}
        expense={editing === 'new' ? null : editing}
        projects={projects}
        onClose={() => setEditing(null)}
        onSubmit={data => {
          if (editing && editing !== 'new') {
            onUpdate(editing.id, data);
            toast('Pengeluaran diperbarui');
          } else {
            onAdd(data);
            toast('Pengeluaran dicatat');
          }
          setEditing(null);
        }}
      />
    </div>
  );
};

const ExpenseForm: React.FC<{
  open: boolean;
  expense: LogPengeluaranOps | null;
  projects: Project[];
  onClose: () => void;
  onSubmit: (data: Omit<LogPengeluaranOps, 'id'>) => void;
}> = ({ open, expense, projects, onClose, onSubmit }) => {
  const { toast } = useFeedback();
  const blank = (): Omit<LogPengeluaranOps, 'id'> => ({
    tanggal: isoToday(),
    deskripsi: '',
    kategori: 'Transport & Bensin',
    nominal: 0,
    dibayarOleh: 'Kas Kantor',
    status: 'Lunas',
    bulan: isoToday().slice(0, 7),
    tahun: Number(isoToday().slice(0, 4)),
    allocationType: 'PROJECT',
    projectId: '',
    noBukti: '',
    notes: ''
  });
  const [form, setForm] = useState(blank());
  const [categoryTouched, setCategoryTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(expense ? { ...blank(), ...expense } : blank());
    setCategoryTouched(Boolean(expense));
  }, [open, expense?.id]);

  const set = <K extends keyof LogPengeluaranOps>(key: K, value: LogPengeluaranOps[K]) => setForm(f => ({ ...f, [key]: value }));
  const recentProjects = useMemo(() => [...projects].sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || '')).slice(0, 60), [projects]);

  const submit = () => {
    if (!form.deskripsi.trim() || form.nominal <= 0) {
      toast('Isi keterangan dan nominal', 'error');
      return;
    }
    if (form.allocationType === 'PROJECT' && !form.projectId) {
      toast('Pilih event yang terkait, atau ubah ke overhead', 'error');
      return;
    }
    const project = projects.find(p => p.id === form.projectId);
    onSubmit({
      ...form,
      bulan: form.tanggal.slice(0, 7),
      tahun: Number(form.tanggal.slice(0, 4)),
      projectId: form.allocationType === 'PROJECT' ? form.projectId : undefined,
      projectName: form.allocationType === 'PROJECT' ? project?.client : undefined
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={expense ? 'Ubah' : 'Catat'}
      accent="pengeluaran"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" onClick={submit}>
            Simpan
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Keterangan" className="sm:col-span-2">
          {id => (
            <Input
              id={id}
              autoFocus
              value={form.deskripsi}
              placeholder="mis. Bensin & tol ke venue"
              onChange={e => {
                const text = e.target.value;
                const guess = categoryTouched ? null : suggestCategory(text);
                setForm(f => ({ ...f, deskripsi: text, ...(guess ? { kategori: guess } : {}) }));
              }}
            />
          )}
        </Field>
        <Field label="Nominal">{id => <MoneyInput id={id} value={form.nominal} onValueChange={v => set('nominal', v)} />}</Field>
        <Field label="Tanggal">{id => <Input id={id} type="date" value={form.tanggal} onChange={e => set('tanggal', e.target.value)} />}</Field>
        <Field label="Kategori" hint={!categoryTouched && form.deskripsi ? 'Ditebak dari keterangan' : undefined}>
          {id => (
            <Select
              id={id}
              value={form.kategori}
              onChange={e => {
                setCategoryTouched(true);
                set('kategori', e.target.value as ExpenseCategory);
              }}
            >
              {EXPENSE_CATEGORIES.map(c => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Dibayar oleh">
          {id => (
            <Select
              id={id}
              value={form.dibayarOleh}
              onChange={e => {
                const who = e.target.value as PaidByPerson;
                setForm(f => ({ ...f, dibayarOleh: who, status: isPersonalPayer(who) ? 'Talangan - Belum Diganti' : 'Lunas' }));
              }}
            >
              {PAID_BY.map(p => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Untuk" className="sm:col-span-2">
          {() => (
            <Segmented<'PROJECT' | 'OVERHEAD' | 'STOCK' | 'ASET'>
              layoutId="exp-form-alloc"
              size="sm"
              value={form.allocationType || 'OVERHEAD'}
              onChange={v => set('allocationType', v)}
              options={[
                { value: 'PROJECT', label: 'Event tertentu' },
                { value: 'OVERHEAD', label: 'Overhead kantor' },
                { value: 'STOCK', label: 'Stok & saldo WA' },
                { value: 'ASET', label: 'Beli alat' }
              ]}
            />
          )}
        </Field>
        {form.allocationType === 'PROJECT' && (
          <Field label="Event" className="sm:col-span-2">
            {id => (
              <Select id={id} value={form.projectId || ''} onChange={e => set('projectId', e.target.value)}>
                <option value="">Pilih event…</option>
                {recentProjects.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.client} · {p.eventDate ? formatDateShort(p.eventDate) : 'tanpa tanggal'}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {isPersonalPayer(form.dibayarOleh) && (
          <Field label="Status" className="sm:col-span-2">
            {() => (
              <Segmented<'Talangan - Belum Diganti' | 'Lunas'>
                layoutId="exp-form-status"
                size="sm"
                value={form.status}
                onChange={v => set('status', v)}
                options={[
                  { value: 'Talangan - Belum Diganti', label: 'Talangan, belum diganti' },
                  { value: 'Lunas', label: 'Sudah diganti kas' }
                ]}
              />
            )}
          </Field>
        )}
        <Field label="No. bukti">{id => <Input id={id} value={form.noBukti || ''} onChange={e => set('noBukti', e.target.value)} placeholder="Opsional" />}</Field>
        <Field label="Foto bukti">
          {() => (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-zinc-300 px-3 py-2 text-xs text-zinc-500 hover:border-zinc-400">
              {form.buktiTransfer?.startsWith('data:image') ? <img src={form.buktiTransfer} alt="" className="h-6 w-6 rounded object-cover" /> : <ImagePlus className="h-4 w-4" />}
              {form.buktiTransfer?.startsWith('data:image') ? 'Ganti foto' : 'Upload foto'}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async e => {
                  const file = e.target.files?.[0];
                  if (file) set('buktiTransfer', await readImageFile(file, 1000, 'image/jpeg'));
                }}
              />
            </label>
          )}
        </Field>
        <Field label="Catatan" className="sm:col-span-2">
          {id => <Textarea id={id} rows={2} value={form.notes || ''} onChange={e => set('notes', e.target.value)} />}
        </Field>
      </div>
    </Modal>
  );
};
