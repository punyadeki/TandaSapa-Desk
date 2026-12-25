import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Check, ChevronDown, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ConsumableStockItem, CostingParams, MasterBahanDanSubs, MasterCrewRate, MasterPaket, MasterPeralatan, PaketRecipe } from '../types';
import { PRICELIST_2026 } from '../data/pricelist';
import { formatCurrencyIDR } from '../utils/formatters';
import { applyCosting, computePaketCosting, CostLine, deriveUnitCosts, recipeFor, DEFAULT_RECIPES } from '../utils/paketCosting';

interface MasterPaketPageProps {
  paketList: MasterPaket[];
  crewRates: MasterCrewRate[];
  peralatanList: MasterPeralatan[];
  bahanSubsList: MasterBahanDanSubs[];
  consumableStocks: ConsumableStockItem[];
  costingParams: CostingParams;
  projectsCount: number;
  onUpdatePaket: (list: MasterPaket[]) => void;
  onUpdateCostingParams: (params: CostingParams) => void;
  onRecalibrateAllProjects: () => void;
}

const HPP_KEYS: CostLine['key'][] = ['hppGajiSpv', 'hppGajiCrew', 'hppBackend', 'hppBahan', 'hppWaGateway', 'hppOps', 'hppDepresiasi'];
// hppGajiCrew disimpan per operator, jadi dikalikan jumlah operator paket
const storedTotal = (p: MasterPaket) =>
  HPP_KEYS.reduce((s, k) => s + (Number(p[k]) || 0) * (k === 'hppGajiCrew' ? recipeFor(p).operatorCount : 1), 0);

const LINE_TONES: Record<CostLine['key'], string> = {
  hppGajiSpv: 'bg-zinc-900',
  hppGajiCrew: 'bg-zinc-700',
  hppBackend: 'bg-zinc-500',
  hppBahan: 'bg-zinc-400',
  hppWaGateway: 'bg-zinc-300',
  hppOps: 'bg-stone-400',
  hppDepresiasi: 'bg-stone-300'
};

export const MasterPaketPage: React.FC<MasterPaketPageProps> = ({
  paketList,
  crewRates,
  peralatanList,
  bahanSubsList,
  consumableStocks,
  costingParams,
  projectsCount,
  onUpdatePaket,
  onUpdateCostingParams,
  onRecalibrateAllProjects
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<MasterPaket | null>(null);
  const [justApplied, setJustApplied] = useState(false);

  const units = useMemo(
    () => deriveUnitCosts({ crewRates, peralatanList, bahanSubsList, consumableStocks, params: costingParams }),
    [crewRates, peralatanList, bahanSubsList, consumableStocks, costingParams]
  );

  const rows = paketList.map(p => {
    const subject = editingId === p.id && draft ? draft : p;
    return { paket: subject, costing: computePaketCosting(subject, units) };
  });

  // Packages whose saved HPP (used by project calculations) no longer matches the recipe
  const outOfSync = rows.filter(({ paket, costing }) => editingId !== paket.id && Math.abs(storedTotal(paket) - costing.totalHpp) > 1);

  const applyAll = () => {
    onUpdatePaket(paketList.map(p => applyCosting(p, computePaketCosting(p, units))));
    setJustApplied(true);
  };

  const startEdit = (p: MasterPaket) => {
    setEditingId(p.id);
    setDraft({ ...p, recipe: { ...recipeFor(p) } });
  };
  const saveEdit = () => {
    if (!draft) return;
    const applied = applyCosting(draft, computePaketCosting(draft, units));
    onUpdatePaket(paketList.map(p => (p.id === draft.id ? applied : p)));
    setEditingId(null);
    setDraft(null);
    setJustApplied(true);
  };
  const addPaket = () => {
    const base: MasterPaket = {
      id: `p-${Date.now()}`,
      namaPaket: 'Paket Baru',
      serviceType: 'Paket Digital Guestbook',
      deskripsi: '',
      maxQuota: 200,
      harga: PRICELIST_2026.packages.Standard.price,
      durationHours: 3,
      recipe: { ...DEFAULT_RECIPES.Standard }
    };
    onUpdatePaket([...paketList, applyCosting(base, computePaketCosting(base, units))]);
    startEdit(base);
  };
  const removePaket = (p: MasterPaket) => {
    if (window.confirm(`Hapus paket "${p.namaPaket}"? Project lama tetap memakai snapshot HPP-nya.`)) {
      onUpdatePaket(paketList.filter(x => x.id !== p.id));
    }
  };

  const setParam = (key: keyof CostingParams, value: number) => onUpdateCostingParams({ ...costingParams, [key]: value });
  const setRecipe = (key: keyof PaketRecipe, value: PaketRecipe[keyof PaketRecipe]) =>
    draft && setDraft({ ...draft, recipe: { ...recipeFor(draft), [key]: value } });

  return (
    <div className="space-y-8">
      {/* Assumptions */}
      <section className="overflow-hidden rounded-2xl bg-ink text-white">
        <div className="flex flex-col gap-1 border-b border-white/10 px-6 py-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">Dasar perhitungan</p>
            <h2 className="mt-2 font-serif text-2xl font-normal text-white">
              Asumsi <span className="italic text-white/40">biaya per event.</span>
            </h2>
          </div>
          <p className="max-w-md text-xs font-light text-white/50">
            HPP setiap paket dihitung otomatis dari resep di bawah dan harga satuan ini. Ubah sumbernya di Master Data, angka paket ikut menyesuaikan.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-px bg-white/10 lg:grid-cols-4">
          <ParamInput label="Target event / bulan" value={costingParams.targetEventsPerMonth} suffix="event" onChange={v => setParam('targetEventsPerMonth', Math.max(1, v))} hint="Pembagi penyusutan & biaya rutin" />
          <ParamInput label="Konsumsi kru / porsi" value={costingParams.mealCostPerPortion} prefix="Rp" onChange={v => setParam('mealCostPerPortion', v)} hint="Makan kru di venue" />
          <ParamInput label="Biaya WA / pesan" value={costingParams.waCostPerMessage} prefix="Rp" onChange={v => setParam('waCostPerMessage', v)} hint="Tarif per pesan terkirim" />
          <ParamRead label="Stiker thermal / pcs" value={formatCurrencyIDR(units.stickerUnit)} hint="Roll 450 stiker" to="/master/stok" />
          <ParamRead label="Kartu nama / pcs" value={formatCurrencyIDR(units.namecardUnit)} hint="Box 100 lembar" to="/master/stok" />
          <ParamRead
            label="Penyusutan alat"
            value={`${formatCurrencyIDR(units.depreciationPerEvent)} / event`}
            hint={`${formatCurrencyIDR(units.depreciationPerMonth)} / bulan`}
            to="/master/peralatan"
          />
          <ParamRead
            label="Overhead tetap"
            value={`${formatCurrencyIDR(units.overheadPerEvent)} / event`}
            hint={`Biaya rutin ${formatCurrencyIDR(units.fixedCostPerMonth)} / bulan`}
            to="/master/biaya-rutin"
          />
          <ParamRead label="Rate card kru" value={`${crewRates.length} posisi`} hint="SPV, operator, backend" to="/master/kru" />
        </div>
      </section>

      {/* Sync status */}
      <AnimatePresence initial={false}>
        {outOfSync.length > 0 ? (
          <motion.div
            key="out"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 md:flex-row md:items-center md:justify-between"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="text-sm font-semibold text-amber-950">HPP tersimpan belum sesuai hasil hitung</p>
                <p className="mt-0.5 text-xs text-amber-800">
                  {outOfSync.map(r => `${r.paket.namaPaket}: tersimpan ${formatCurrencyIDR(storedTotal(r.paket))} → seharusnya ${formatCurrencyIDR(r.costing.totalHpp)}`).join(' · ')}
                </p>
              </div>
            </div>
            <button onClick={applyAll} className="btn-pill shrink-0">
              <Check className="h-3.5 w-3.5" /> Terapkan ke semua paket
            </button>
          </motion.div>
        ) : (
          justApplied &&
          projectsCount > 0 && (
            <motion.div
              key="applied"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 md:flex-row md:items-center md:justify-between"
            >
              <p className="text-sm text-zinc-700">HPP paket sudah diperbarui. Project yang sudah ada masih memakai snapshot HPP lama. Kalibrasi tidak mengubah harga project yang sudah deal.</p>
              <button onClick={onRecalibrateAllProjects} className="btn-ghost shrink-0">
                <RefreshCw className="h-3.5 w-3.5" /> Kalibrasi ulang {projectsCount} project
              </button>
            </motion.div>
          )
        )}
      </AnimatePresence>

      {/* Packages */}
      <div className="grid gap-6 xl:grid-cols-3">
        {rows.map(({ paket, costing }) => {
          const editing = editingId === paket.id;
          const r = recipeFor(paket);
          const price = paket.harga || 0;
          const share = (n: number) => (price > 0 ? `${Math.max(0, Math.min(100, (n / price) * 100))}%` : '0%');
          return (
            <motion.article layout key={paket.id} className={`card flex flex-col overflow-hidden ${editing ? 'ring-2 ring-zinc-900' : ''}`}>
              <header className="border-b border-zinc-100 p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="eyebrow">
                      {paket.maxQuota} pax · {paket.durationHours || r.baseShiftHours} jam
                    </p>
                    {editing ? (
                      <input
                        value={draft!.namaPaket}
                        onChange={e => setDraft({ ...draft!, namaPaket: e.target.value })}
                        className="mt-2 w-full rounded-lg border border-zinc-200 px-2 py-1 font-serif text-2xl"
                      />
                    ) : (
                      <h3 className="mt-2 font-serif text-3xl font-normal text-zinc-900">{paket.namaPaket}</h3>
                    )}
                  </div>
                  {!editing && (
                    <button onClick={() => removePaket(paket)} className="rounded-full p-2 text-zinc-300 hover:bg-rose-50 hover:text-rose-600" aria-label={`Hapus ${paket.namaPaket}`}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <p className="mt-3 font-serif text-2xl text-zinc-900">{formatCurrencyIDR(price)}</p>
                <p className="text-xs text-zinc-400">{paket.maxQuota ? `${formatCurrencyIDR(Math.round(price / paket.maxQuota))} per tamu` : ''}</p>

                {/* Price split */}
                <div className="mt-5 flex h-2 overflow-hidden rounded-full bg-zinc-100">
                  <span className="h-full bg-zinc-900" style={{ width: share(costing.totalHpp) }} title="HPP" />
                  <span className="h-full bg-zinc-400" style={{ width: share(costing.overheadPerEvent) }} title="Overhead" />
                  <span className="h-full bg-emerald-500" style={{ width: share(Math.max(0, costing.netProfit)) }} title="Laba bersih" />
                </div>
                <div className="mt-2 flex justify-between text-[10px] text-zinc-400">
                  <span>HPP {Math.round((costing.totalHpp / (price || 1)) * 100)}%</span>
                  <span>Overhead {Math.round((costing.overheadPerEvent / (price || 1)) * 100)}%</span>
                  <span className={costing.netProfit < 0 ? 'text-rose-600' : 'text-emerald-600'}>Laba {Math.round(costing.netMarginPct)}%</span>
                </div>
              </header>

              {editing && draft ? (
                <RecipeEditor draft={draft} setDraft={setDraft} setRecipe={setRecipe} crewRates={crewRates} />
              ) : null}

              <ul className="flex-1 divide-y divide-zinc-100 px-6">
                {costing.lines.map(line => (
                  <li key={line.key} className={`flex items-start justify-between gap-4 py-3 ${line.amount === 0 ? 'opacity-40' : ''}`}>
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${LINE_TONES[line.key]}`} />
                      <div className="min-w-0">
                        <p className="text-sm text-zinc-800">{line.label}</p>
                        <p className="text-[11px] leading-snug text-zinc-400">{line.formula}</p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs text-zinc-900">{formatCurrencyIDR(line.amount)}</span>
                  </li>
                ))}
              </ul>

              <footer className="space-y-1.5 border-t border-zinc-100 bg-canvas/60 p-6 text-sm">
                <Row label="Total HPP" value={formatCurrencyIDR(costing.totalHpp)} strong />
                <Row label={`Laba kotor · ${costing.grossMarginPct.toFixed(1)}%`} value={formatCurrencyIDR(costing.grossProfit)} />
                <Row label="Overhead tetap / event" value={`− ${formatCurrencyIDR(costing.overheadPerEvent)}`} muted />
                <Row
                  label={`Laba bersih · ${costing.netMarginPct.toFixed(1)}%`}
                  value={formatCurrencyIDR(costing.netProfit)}
                  strong
                  tone={costing.netProfit < 0 ? 'text-rose-600' : 'text-emerald-700'}
                />
                <div className="flex gap-2 pt-4">
                  {editing ? (
                    <>
                      <button onClick={saveEdit} className="btn-pill flex-1">
                        <Check className="h-3.5 w-3.5" /> Simpan
                      </button>
                      <button
                        onClick={() => {
                          setEditingId(null);
                          setDraft(null);
                        }}
                        className="btn-ghost"
                      >
                        Batal
                      </button>
                    </>
                  ) : (
                    <button onClick={() => startEdit(paket)} className="btn-ghost flex-1" disabled={!!editingId}>
                      Edit harga & resep
                    </button>
                  )}
                </div>
              </footer>
            </motion.article>
          );
        })}

        <button
          onClick={addPaket}
          disabled={!!editingId}
          className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-zinc-200 text-zinc-400 transition-colors hover:border-zinc-400 hover:text-zinc-700 disabled:opacity-40"
        >
          <Plus className="h-5 w-5" />
          <span className="text-xs font-semibold uppercase tracking-[0.15em]">Tambah paket</span>
        </button>
      </div>

      <p className="text-xs leading-relaxed text-zinc-400">
        Catatan: honor dasar kru dianggap mencakup {DEFAULT_RECIPES.Standard.baseShiftHours} jam; jam paket di atas itu dihitung sebagai lembur sesuai rate card. Bahan cetak dihitung dari kuota maksimal paket
        (konservatif). Tamu di atas kuota punya HPP sendiri di add-on kuota. Overhead tetap tidak masuk HPP, tapi dipakai sebagai alokasi overhead default saat membuat project baru.
      </p>
    </div>
  );
};

const ParamInput: React.FC<{ label: string; value: number; onChange: (v: number) => void; hint: string; prefix?: string; suffix?: string }> = ({ label, value, onChange, hint, prefix, suffix }) => (
  <label className="block bg-ink p-5">
    <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/40">{label}</span>
    <span className="mt-2 flex items-baseline gap-1.5 border-b border-white/20 pb-1 focus-within:border-white">
      {prefix && <span className="text-sm text-white/40">{prefix}</span>}
      <input
        type="number"
        min={0}
        value={value}
        onChange={e => onChange(Number(e.target.value) || 0)}
        className="w-full bg-transparent font-serif text-xl text-white outline-none focus:!border-0 focus:!ring-0"
      />
      {suffix && <span className="text-xs text-white/40">{suffix}</span>}
    </span>
    <span className="mt-1.5 block text-[11px] font-light text-white/40">{hint}</span>
  </label>
);

const ParamRead: React.FC<{ label: string; value: string; hint: string; to: string }> = ({ label, value, hint, to }) => (
  <Link to={to} className="group block bg-ink p-5 transition-colors hover:bg-white/[0.04]">
    <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/40">{label}</span>
    <span className="mt-2 block font-serif text-xl text-white">{value}</span>
    <span className="mt-1.5 block text-[11px] font-light text-white/40 group-hover:text-white/70">{hint} →</span>
  </Link>
);

const Row: React.FC<{ label: string; value: string; strong?: boolean; muted?: boolean; tone?: string }> = ({ label, value, strong, muted, tone }) => (
  <div className={`flex items-center justify-between ${muted ? 'text-zinc-400' : 'text-zinc-700'}`}>
    <span className={strong ? 'font-semibold text-zinc-900' : ''}>{label}</span>
    <span className={`font-mono text-xs ${strong ? 'font-semibold' : ''} ${tone || (strong ? 'text-zinc-900' : '')}`}>{value}</span>
  </div>
);

const RecipeEditor: React.FC<{
  draft: MasterPaket;
  setDraft: (p: MasterPaket) => void;
  setRecipe: (key: keyof PaketRecipe, value: PaketRecipe[keyof PaketRecipe]) => void;
  crewRates: MasterCrewRate[];
}> = ({ draft, setDraft, setRecipe, crewRates }) => {
  const [open, setOpen] = useState(true);
  const r = recipeFor(draft);
  const field = 'w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900';
  const num = (label: string, value: number, onChange: (v: number) => void, step = 1) => (
    <label className="block">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">{label}</span>
      <input type="number" min={0} step={step} value={value} onChange={e => onChange(Number(e.target.value) || 0)} className={field} />
    </label>
  );
  const rateSelect = (label: string, value: string, onChange: (v: string) => void) => (
    <label className="block">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)} className={field}>
        {crewRates.map(c => (
          <option key={c.id} value={c.id}>
            {c.role} · {formatCurrencyIDR(c.feePerEvent)}
          </option>
        ))}
      </select>
    </label>
  );
  const toggle = (label: string, value: boolean, onChange: (v: boolean) => void) => (
    <label className="flex items-center gap-2 text-xs text-zinc-700">
      <input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} className="rounded border-zinc-300" />
      {label}
    </label>
  );

  return (
    <div className="border-b border-zinc-100 bg-canvas/60">
      <button onClick={() => setOpen(o => !o)} className="flex w-full items-center justify-between px-6 py-3 text-left">
        <span className="eyebrow">Harga & resep</span>
        <ChevronDown className={`h-4 w-4 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="grid grid-cols-2 gap-3 px-6 pb-5">
              {num('Harga jual', draft.harga, v => setDraft({ ...draft, harga: v }), 50000)}
              {num('Kuota (pax)', draft.maxQuota, v => setDraft({ ...draft, maxQuota: v }), 10)}
              {num('Durasi (jam)', draft.durationHours || 3, v => setDraft({ ...draft, durationHours: v }))}
              {num('Jam tercakup honor', r.baseShiftHours, v => setRecipe('baseShiftHours', v))}
              {num('Jumlah SPV', r.spvCount, v => setRecipe('spvCount', v))}
              {rateSelect('Tarif SPV', r.spvRateId, v => setRecipe('spvRateId', v))}
              {num('Jumlah operator', r.operatorCount, v => setRecipe('operatorCount', Math.max(1, v)))}
              {rateSelect('Tarif operator', r.operatorRateId, v => setRecipe('operatorRateId', v))}
              {num('Stiker / tamu', r.stickersPerGuest, v => setRecipe('stickersPerGuest', v))}
              {num('Kartu nama / tamu', r.namecardsPerGuest, v => setRecipe('namecardsPerGuest', v))}
              {num('Pesan WA / tamu', r.waMessagesPerGuest, v => setRecipe('waMessagesPerGuest', v))}
              {num('Porsi makan / kru', r.mealsPerCrew, v => setRecipe('mealsPerCrew', v))}
              {num('Transport (Rp)', r.transport, v => setRecipe('transport', v), 10000)}
              <div className="col-span-2 flex flex-wrap gap-x-5 gap-y-2 pt-1">
                {toggle('Termasuk backend (data & QR)', r.includeBackend, v => setRecipe('includeBackend', v))}
                {toggle('Pakai hardware Tandasapa', r.usesHardware, v => setRecipe('usesHardware', v))}
              </div>
              <label className="col-span-2 block">
                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Deskripsi / fasilitas</span>
                <textarea rows={2} value={draft.deskripsi} onChange={e => setDraft({ ...draft, deskripsi: e.target.value })} className={field} />
              </label>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
