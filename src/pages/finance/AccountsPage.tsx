import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowRightLeft, ArrowUpRight, Landmark, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { LogPengeluaranOps, MutationRecord, PayrollRecord, Project } from '../../types';
import { Badge, Card, CardHeader, EmptyState, Segmented } from '../../components/ui/Card';
import { Button, IconButton } from '../../components/ui/Button';
import { Field, Input, MoneyInput, Select } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useFeedback } from '../../components/ui/Feedback';
import { formatDateShort, isCancelled, isoToday, relativeDay } from '../../utils/status';
import { ESCROW_DAYS, heldClientFunds } from '../../features/finance/funds';
import { rp, rpSigned } from './financeShared';

export interface MutationPrefill {
  dariRekening?: string;
  keRekening?: string;
  kategori?: string;
  keterangan?: string;
  nominal?: number;
  projectId?: string;
}

interface AccountsPageProps {
  projects: Project[];
  expenses: LogPengeluaranOps[];
  payrolls: PayrollRecord[];
  mutations: MutationRecord[];
  pettyCashFloat: number;
  prefill: MutationPrefill | null;
  onPrefillConsumed: () => void;
  onAddMutation: (m: MutationRecord) => void;
  onDeleteMutation: (id: string) => void;
  onSetPettyCashFloat: (amount: number) => void;
}

type Account = 'ESCROW' | 'OPERASIONAL' | 'LABA' | 'PETTY CASH';
const ACCOUNTS: { key: Account; label: string; note: string }[] = [
  { key: 'ESCROW', label: 'Escrow', note: 'DP acara yang masih jauh' },
  { key: 'OPERASIONAL', label: 'Operasional', note: 'Pembayaran klien & biaya harian' },
  { key: 'LABA', label: 'Laba', note: 'Laba ditahan' },
  { key: 'PETTY CASH', label: 'Petty cash', note: 'Kas kecil lapangan' }
];
const PARTIES = ['KLIEN', 'TIM INTERNAL', 'TIM LAPANGAN', 'VENDOR', 'PENGELUARAN OPS'];
/** Automatic ledger rows are changed where they come from: the expense list or the project */
const sourceOf = (m: MutationRecord): { to: string; label: string; meta: string } | null =>
  m.id.startsWith('auto-exp-')
    ? { to: `/keuangan/pengeluaran?bulan=${(m.tanggal || '').slice(0, 7)}`, label: `Kelola di Pengeluaran: ${m.keterangan}`, meta: 'dari Pengeluaran' }
    : m.isAuto && m.projectId
      ? { to: `/project?p=${m.projectId}`, label: `Buka project: ${m.keterangan}`, meta: 'dari project' }
      : null;

const KINDS = ['Transfer internal', 'Amankan DP ke escrow', 'Cairkan escrow', 'Tarik laba', 'Gaji founder', 'Isi petty cash', 'Modal awal', 'Lain-lain'];

export const AccountsPage: React.FC<AccountsPageProps> = ({
  projects,
  expenses,
  payrolls,
  mutations,
  pettyCashFloat,
  prefill,
  onPrefillConsumed,
  onAddMutation,
  onDeleteMutation,
  onSetPettyCashFloat
}) => {
  const { toast, confirm } = useFeedback();
  const [filter, setFilter] = useState<Account | 'ALL'>('ALL');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<MutationPrefill | null>(null);
  const [editFloat, setEditFloat] = useState(false);

  useEffect(() => {
    if (prefill) {
      setForm(prefill);
      onPrefillConsumed();
    }
  }, [prefill]);

  /** Ledger = manual transfers + movements implied by client payments, paid expenses and legacy payroll */
  const ledger = useMemo(() => {
    const rows: MutationRecord[] = [...mutations];
    projects.forEach(p => {
      (
        [
          ['dp', 'DP', p.dpAmount, p.dpDate],
          ['p1', 'Pelunasan', p.pelunasan1Amount, p.pelunasan1Date],
          ['pf', 'Pelunasan akhir', p.pelunasanFinalAmount, p.pelunasanFinalDate]
        ] as const
      ).forEach(([key, label, amount, date]) => {
        if ((amount || 0) > 0)
          rows.push({ id: `auto-${key}-${p.id}`, tanggal: date || p.dealDate || p.eventDate, dariRekening: 'KLIEN', keRekening: 'OPERASIONAL', nominal: amount || 0, kategori: 'Pembayaran klien', keterangan: `${label} · ${p.client}`, isAuto: true, projectId: p.id });
      });
    });
    expenses
      .filter(e => e.status === 'Lunas')
      .forEach(e =>
        rows.push({
          id: `auto-exp-${e.id}`,
          tanggal: e.tanggal,
          dariRekening: e.dibayarOleh === 'Petty Cash' || e.dibayarOleh === 'Tim Lapangan' ? 'PETTY CASH' : 'OPERASIONAL',
          keRekening: 'PENGELUARAN OPS',
          nominal: e.nominal,
          kategori: 'Pengeluaran',
          keterangan: e.deskripsi,
          isAuto: true
        })
      );
    payrolls
      .filter(p => p.status === 'Paid')
      .forEach(p =>
        rows.push({ id: `auto-pay-${p.id}`, tanggal: p.paymentDate || `${p.year}-${String(p.month).padStart(2, '0')}-28`, dariRekening: 'OPERASIONAL', keRekening: 'TIM INTERNAL', nominal: p.totalPayout, kategori: 'Gaji founder', keterangan: `Gaji ${p.personName}`, isAuto: true })
      );
    return rows.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  }, [mutations, projects, expenses, payrolls]);

  const balances = useMemo(() => {
    const b: Record<Account, number> = { ESCROW: 0, OPERASIONAL: 0, LABA: 0, 'PETTY CASH': pettyCashFloat };
    ledger.forEach(m => {
      if (m.dariRekening in b) b[m.dariRekening as Account] -= m.nominal;
      if (m.keRekening in b) b[m.keRekening as Account] += m.nominal;
    });
    return b;
  }, [ledger, pettyCashFloat]);

  const held = useMemo(() => heldClientFunds(projects, mutations), [projects, mutations]);
  const actions = held.filter(h => h.action);
  const deposits = held.filter(h => h.upcoming);
  const depositTotal = deposits.reduce((s, h) => s + h.paid, 0);

  const visible = ledger.filter(m => (filter === 'ALL' || m.dariRekening === filter || m.keRekening === filter) && (!query || `${m.keterangan} ${m.kategori}`.toLowerCase().includes(query.toLowerCase())));

  const removeMutation = async (m: MutationRecord) => {
    const ok = await confirm({ title: 'Hapus mutasi?', message: `${m.keterangan || m.kategori} · ${rp(m.nominal)}`, confirmLabel: 'Hapus', danger: true });
    if (ok) {
      onDeleteMutation(m.id);
      toast('Mutasi dihapus');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-zinc-200/80 bg-zinc-200/80 lg:grid-cols-4">
        {ACCOUNTS.map(a => (
          <button
            key={a.key}
            type="button"
            onClick={() => setFilter(filter === a.key ? 'ALL' : a.key)}
            className={`bg-white p-5 text-left transition-colors hover:bg-zinc-50 ${filter === a.key ? '!bg-ink text-white' : ''}`}
          >
            <p className={`eyebrow ${filter === a.key ? '!text-white/50' : '!text-zinc-400'}`}>{a.label}</p>
            <p className={`mt-2.5 font-serif text-2xl ${balances[a.key] < 0 ? (filter === a.key ? 'text-rose-300' : 'text-rose-600') : ''}`}>{rpSigned(balances[a.key])}</p>
            <p className={`mt-1 text-xs font-light ${filter === a.key ? 'text-white/50' : 'text-zinc-400'}`}>
              {a.key === 'PETTY CASH' ? `Modal awal ${rp(pettyCashFloat)}` : a.note}
            </p>
          </button>
        ))}
      </div>

      {actions.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader title="Perlu" accent="dipindahkan" description={`DP acara yang masih lebih dari ${ESCROW_DAYS} hari diamankan di escrow; dicairkan ke operasional saat acara mendekat.`} />
          <ul className="divide-y divide-zinc-100">
            {actions.map(h => (
              <li key={h.project.id} className="flex flex-wrap items-center gap-3 px-5 py-3 md:px-6">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-zinc-900">{h.project.client}</p>
                  <p className="text-[11px] text-zinc-400">
                    Acara {formatDateShort(h.project.eventDate)} · {isCancelled(h.project) ? 'dibatalkan' : relativeDay(h.days)} · diterima {rp(h.paid)}
                  </p>
                </div>
                <span className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                  {h.action === 'secure' ? 'Operasional' : 'Escrow'} <ArrowRight className="h-3 w-3" /> {h.action === 'secure' ? 'Escrow' : 'Operasional'}
                </span>
                <span className="w-28 text-right font-mono text-xs text-zinc-900">{rp(h.amount)}</span>
                <Button
                  size="sm"
                  aria-label={`Catat pemindahan dana ${h.project.client}`}
                  onClick={() =>
                    setForm({
                      dariRekening: h.action === 'secure' ? 'OPERASIONAL' : 'ESCROW',
                      keRekening: h.action === 'secure' ? 'ESCROW' : 'OPERASIONAL',
                      kategori: h.action === 'secure' ? 'Amankan DP ke escrow' : 'Cairkan escrow',
                      nominal: h.amount,
                      projectId: h.project.id,
                      keterangan: `${h.action === 'secure' ? 'Amankan DP' : 'Cairkan dana'} · ${h.project.client}`
                    })
                  }
                >
                  Catat
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {deposits.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader title="Dana titipan" accent="klien" description="Uang yang sudah diterima untuk acara yang belum berlangsung — belum boleh dihitung sebagai laba." actions={<span className="font-mono text-sm text-zinc-900">{rp(depositTotal)}</span>} />
          <ul className="divide-y divide-zinc-100">
            {deposits.map(h => (
              <li key={h.project.id} className="flex items-center justify-between gap-4 px-5 py-2.5 text-sm md:px-6">
                <span className="min-w-0 truncate text-zinc-700">
                  {h.project.client} <span className="text-[11px] text-zinc-400">· {formatDateShort(h.project.eventDate)}</span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  {h.inEscrow > 0 && <Badge tone="dark">Escrow {rp(h.inEscrow)}</Badge>}
                  <span className="font-mono text-xs text-zinc-900">{rp(h.paid)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="overflow-hidden">
        <CardHeader
          title="Riwayat"
          accent="mutasi"
          description={filter === 'ALL' ? 'Semua rekening' : `Rekening ${ACCOUNTS.find(a => a.key === filter)?.label}`}
          actions={
            <>
              <label className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-zinc-400" />
                <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari…" className="w-40 rounded-full border border-zinc-200 bg-white py-1.5 pl-9 pr-3 text-xs focus:border-zinc-900" />
              </label>
              <Button size="sm" icon={Pencil} onClick={() => setEditFloat(true)}>
                Petty cash
              </Button>
              <Button size="sm" variant="primary" icon={Plus} onClick={() => setForm({})}>
                Catat mutasi
              </Button>
            </>
          }
        />
        {visible.length === 0 ? (
          <EmptyState icon={Landmark} title="Belum ada" accent="mutasi." compact description="Pembayaran klien dan pengeluaran otomatis muncul di sini; transfer antar rekening dicatat manual." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <tbody className="divide-y divide-zinc-100">
                {visible.slice(0, 300).map(m => {
                  const outOfView = filter !== 'ALL' && m.dariRekening === filter;
                  const source = sourceOf(m);
                  return (
                    <tr key={m.id} className="bg-white">
                      <td className="w-28 whitespace-nowrap px-5 py-2.5 text-xs text-zinc-500">{formatDateShort(m.tanggal)}</td>
                      <td className="px-3 py-2.5">
                        <p className="text-sm text-zinc-800">{m.keterangan || m.kategori}</p>
                        <p className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                          {labelOf(m.dariRekening)} <ArrowRight className="h-3 w-3" /> {labelOf(m.keRekening)}
                          {m.isAuto ? <span>· otomatis{source ? ` ${source.meta}` : ''}</span> : <span>· {m.kategori}</span>}
                        </p>
                      </td>
                      <td className={`whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs ${outOfView ? 'text-rose-600' : 'text-zinc-900'}`}>
                        {outOfView ? `(${rp(m.nominal)})` : rp(m.nominal)}
                      </td>
                      <td className="w-12 px-3 py-2.5 text-right">
                        {!m.isAuto ? (
                          <IconButton icon={Trash2} label={`Hapus mutasi ${m.keterangan}`} tone="danger" onClick={() => removeMutation(m)} />
                        ) : (
                          source && (
                            <Link
                              to={source.to}
                              aria-label={source.label}
                              title={source.label}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
                            >
                              <ArrowUpRight className="h-4 w-4" />
                            </Link>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <MutationForm
        prefill={form}
        projects={projects}
        onClose={() => setForm(null)}
        onSubmit={m => {
          onAddMutation(m);
          toast('Mutasi tercatat');
          setForm(null);
        }}
      />

      <Modal
        open={editFloat}
        onClose={() => setEditFloat(false)}
        size="sm"
        title="Modal"
        accent="petty cash"
        description="Saldo awal kas kecil sebelum pengeluaran lapangan dikurangkan."
        footer={
          <Button variant="primary" onClick={() => setEditFloat(false)}>
            Selesai
          </Button>
        }
      >
        <MoneyInput value={pettyCashFloat} onValueChange={onSetPettyCashFloat} aria-label="Modal petty cash" />
      </Modal>
    </div>
  );
};

const labelOf = (acc: string) => ACCOUNTS.find(a => a.key === acc)?.label ?? acc.charAt(0) + acc.slice(1).toLowerCase();

const MutationForm: React.FC<{ prefill: MutationPrefill | null; projects: Project[]; onClose: () => void; onSubmit: (m: MutationRecord) => void }> = ({ prefill, projects, onClose, onSubmit }) => {
  const { toast } = useFeedback();
  const [draft, setDraft] = useState({ tanggal: isoToday(), dariRekening: 'OPERASIONAL', keRekening: 'ESCROW', nominal: 0, kategori: KINDS[0], keterangan: '', projectId: '' });

  useEffect(() => {
    if (prefill) setDraft({ tanggal: isoToday(), dariRekening: 'OPERASIONAL', keRekening: 'ESCROW', nominal: 0, kategori: KINDS[0], keterangan: '', projectId: '', ...prefill } as typeof draft);
  }, [prefill]);

  const options = [...ACCOUNTS.map(a => a.key), ...PARTIES];
  const submit = () => {
    if (draft.nominal <= 0 || draft.dariRekening === draft.keRekening) {
      toast(draft.nominal <= 0 ? 'Isi nominal mutasi' : 'Rekening asal & tujuan tidak boleh sama', 'error');
      return;
    }
    onSubmit({
      id: `mut-${Date.now()}`,
      tanggal: draft.tanggal,
      dariRekening: draft.dariRekening as MutationRecord['dariRekening'],
      keRekening: draft.keRekening as MutationRecord['keRekening'],
      nominal: draft.nominal,
      kategori: draft.kategori,
      keterangan: draft.keterangan,
      projectId: draft.projectId || undefined
    });
  };

  return (
    <Modal
      open={!!prefill}
      onClose={onClose}
      title="Catat"
      accent="mutasi"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" icon={ArrowRightLeft} onClick={submit}>
            Simpan
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Dari">
          {id => (
            <Select id={id} value={draft.dariRekening} onChange={e => setDraft({ ...draft, dariRekening: e.target.value })}>
              {options.map(o => (
                <option key={o} value={o}>
                  {labelOf(o)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Ke">
          {id => (
            <Select id={id} value={draft.keRekening} onChange={e => setDraft({ ...draft, keRekening: e.target.value })}>
              {options.map(o => (
                <option key={o} value={o}>
                  {labelOf(o)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Nominal">{id => <MoneyInput id={id} value={draft.nominal} onValueChange={v => setDraft({ ...draft, nominal: v })} />}</Field>
        <Field label="Tanggal">{id => <Input id={id} type="date" value={draft.tanggal} onChange={e => setDraft({ ...draft, tanggal: e.target.value })} />}</Field>
        <Field label="Jenis">
          {id => (
            <Select id={id} value={draft.kategori} onChange={e => setDraft({ ...draft, kategori: e.target.value })}>
              {Array.from(new Set([draft.kategori, ...KINDS])).map(k => (
                <option key={k}>{k}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Terkait event">
          {id => (
            <Select id={id} value={draft.projectId} onChange={e => setDraft({ ...draft, projectId: e.target.value })}>
              <option value="">Tidak terkait</option>
              {projects
                .filter(p => !isCancelled(p))
                .map(p => (
                  <option key={p.id} value={p.id}>
                    {p.client}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label="Keterangan" className="sm:col-span-2">
          {id => <Input id={id} value={draft.keterangan} onChange={e => setDraft({ ...draft, keterangan: e.target.value })} />}
        </Field>
        {draft.kategori === 'Gaji founder' && <p className="text-[11px] text-zinc-400 sm:col-span-2">Gunakan tujuan “Tim internal” agar tercatat sebagai gaji founder di laporan alokasi.</p>}
      </div>
    </Modal>
  );
};
