import React, { useMemo, useState } from 'react';
import { PackagePlus, Boxes } from 'lucide-react';
import { ConsumableStockItem, LogPengeluaranOps, MasterPaket, Project } from '../../types';
import { Badge, Stat, StatGrid, SplitBar } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Num } from '../../components/ui/DataTable';
import { Field, MoneyInput, NumberInput, Switch } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useFeedback } from '../../components/ui/Feedback';
import { MasterTable } from '../../features/master/MasterTable';
import { recipeFor } from '../../utils/paketCosting';
import { formatCurrencyIDR } from '../../utils/formatters';
import { isCancelled, isProspect, isoToday } from '../../utils/status';

interface StockPageProps {
  items: ConsumableStockItem[];
  projects: Project[];
  paketList: MasterPaket[];
  onChange: (list: ConsumableStockItem[]) => void;
  onAddExpense: (expense: Omit<LogPengeluaranOps, 'id'>) => void;
}

interface StockRow {
  item: ConsumableStockItem;
  used: number;
  reserved: number;
  capacity: number;
  left: number;
  leftPacks: number;
  unitCost: number;
  value: number;
  status: 'Habis' | 'Menipis' | 'Kurang' | 'Aman';
}

/** Units of an item one guest consumes, based on the event's package recipe */
function perGuest(item: ConsumableStockItem, project: Project, paketList: MasterPaket[]): number {
  if (project.serviceType === 'RSVP Saja') return 0;
  const paket = paketList.find(p => p.namaPaket === project.packageName);
  const recipe = paket ? recipeFor(paket) : null;
  if (item.kategori === 'Thermal Sticker') return recipe ? recipe.stickersPerGuest : 2;
  if (item.kategori === 'Kartu Nama') return recipe ? recipe.namecardsPerGuest : 1;
  return 0;
}

export const StockPage: React.FC<StockPageProps> = ({ items, projects, paketList, onChange, onAddExpense }) => {
  const { toast } = useFeedback();
  const [restock, setRestock] = useState<ConsumableStockItem | null>(null);
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState(0);
  const [logExpense, setLogExpense] = useState(true);

  const today = isoToday();
  const deals = projects.filter(p => p.eventDate && !isCancelled(p) && !isProspect(p));

  const rows = useMemo<StockRow[]>(
    () =>
      items.map(item => {
        const used = deals.filter(p => p.eventDate <= today).reduce((s, p) => s + (p.guestCount || 0) * perGuest(item, p, paketList), 0);
        const reserved = deals.filter(p => p.eventDate > today).reduce((s, p) => s + (p.guestCount || 0) * perGuest(item, p, paketList), 0);
        const capacity = (item.stokAwalKemasan || 0) * (item.isiPerKemasan || 1);
        const left = capacity - used;
        const leftPacks = left / (item.isiPerKemasan || 1);
        const unitCost = (item.hargaBeliPerKemasan || 0) / (item.isiPerKemasan || 1);
        const status: StockRow['status'] = left <= 0 ? 'Habis' : left - reserved < 0 ? 'Kurang' : leftPacks < (item.minStokKemasan || 0) ? 'Menipis' : 'Aman';
        return { item, used, reserved, capacity, left, leftPacks, unitCost, value: Math.max(0, left) * unitCost, status };
      }),
    [items, deals, paketList, today]
  );
  const stats = new Map<string, StockRow>(rows.map(r => [r.item.id, r]));

  const openRestock = (item: ConsumableStockItem) => {
    setRestock(item);
    setQty(Math.max(1, item.minStokKemasan || 1));
    setPrice(item.hargaBeliPerKemasan || 0);
    setLogExpense(true);
  };

  const confirmRestock = () => {
    if (!restock || qty <= 0) return;
    onChange(items.map(i => (i.id === restock.id ? { ...i, stokAwalKemasan: (i.stokAwalKemasan || 0) + qty, hargaBeliPerKemasan: price || i.hargaBeliPerKemasan } : i)));
    if (logExpense && price > 0) {
      onAddExpense({
        tanggal: today,
        deskripsi: `Restok ${restock.namaItem} (${qty} ${restock.kemasan.toLowerCase()})`,
        kategori: 'Perlengkapan & ATK',
        nominal: qty * price,
        dibayarOleh: 'Kas Kantor',
        status: 'Lunas',
        bulan: today.slice(0, 7),
        tahun: Number(today.slice(0, 4)),
        allocationType: 'STOCK'
      });
    }
    toast(`${restock.namaItem} +${qty} ${restock.kemasan.toLowerCase()}${logExpense && price > 0 ? ' · tercatat di pengeluaran' : ''}`);
    setRestock(null);
  };

  const low = rows.filter(r => r.status !== 'Aman');

  return (
    <div className="space-y-6">
      <StatGrid columns={3}>
        <Stat label="Nilai stok tersisa" value={formatCurrencyIDR(rows.reduce((s, r) => s + r.value, 0))} />
        <Stat label="Perlu restok" value={low.length ? `${low.length} item` : 'Tidak ada'} hint={low.map(r => r.item.namaItem).join(', ') || 'Semua aman'} tone={low.length ? 'negative' : 'default'} />
        <Stat label="Dipesan acara mendatang" value={`${deals.filter(p => p.eventDate > today).length} event`} hint="Kebutuhan sudah dikurangkan dari stok" />
      </StatGrid>

      <MasterTable<ConsumableStockItem>
        title="Stok"
        accent="bahan habis pakai"
        description="Pemakaian dihitung dari jumlah tamu × resep paket (stiker & kartu per tamu) untuk acara yang sudah berlangsung."
        icon={Boxes}
        itemLabel="Item"
        rows={items}
        columns={[
          {
            key: 'name',
            header: 'Item',
            className: 'min-w-[200px]',
            render: i => (
              <div>
                <p className="text-sm text-zinc-900">{i.namaItem}</p>
                <p className="text-[11px] text-zinc-400">
                  1 {i.kemasan.toLowerCase()} = {i.isiPerKemasan} {i.satuanIsi} · {formatCurrencyIDR((i.hargaBeliPerKemasan || 0) / (i.isiPerKemasan || 1))}/{i.satuanIsi}
                </p>
              </div>
            )
          },
          {
            key: 'level',
            header: 'Sisa',
            className: 'min-w-[200px]',
            render: i => {
              const r = stats.get(i.id)!;
              return (
                <div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono text-zinc-900">{Math.max(0, r.leftPacks).toFixed(1)} {i.kemasan.toLowerCase()}</span>
                    <span className="text-zinc-400">dari {i.stokAwalKemasan}</span>
                  </div>
                  <div className="mt-1.5">
                    <SplitBar total={r.capacity} parts={[{ label: 'Sisa', value: Math.max(0, r.left), className: r.status === 'Aman' ? 'bg-zinc-900' : 'bg-amber-500' }]} />
                  </div>
                </div>
              );
            }
          },
          {
            key: 'reserved',
            header: 'Dipesan',
            align: 'right',
            render: i => {
              const r = stats.get(i.id)!;
              return <Num tone={r.reserved ? 'default' : 'muted'}>{r.reserved ? `${r.reserved.toLocaleString('id-ID')} ${i.satuanIsi}` : '—'}</Num>;
            }
          },
          {
            key: 'status',
            header: 'Status',
            render: i => {
              const s = stats.get(i.id)!.status;
              return <Badge tone={s === 'Aman' ? 'positive' : s === 'Menipis' ? 'warning' : 'negative'}>{s === 'Kurang' ? 'Kurang untuk acara mendatang' : s}</Badge>;
            }
          }
        ]}
        rowActions={i => (
          <Button size="sm" icon={PackagePlus} onClick={() => openRestock(i)} aria-label={`Restok ${i.namaItem}`}>
            Restok
          </Button>
        )}
        fields={[
          { key: 'namaItem', label: 'Nama item', type: 'text', wide: true, required: true },
          { key: 'kategori', label: 'Kategori', type: 'select', options: ['Thermal Sticker', 'Kartu Nama', 'Gelang/Wristband', 'Lainnya'], hint: 'Stiker & kartu nama terhitung otomatis dari resep paket' },
          { key: 'kemasan', label: 'Kemasan', type: 'select', options: ['Roll', 'Box', 'Pack', 'Pcs'] },
          { key: 'isiPerKemasan', label: 'Isi per kemasan', type: 'number' },
          { key: 'satuanIsi', label: 'Satuan isi', type: 'select', options: ['stiker', 'lembar', 'pcs', 'gelang'] },
          { key: 'hargaBeliPerKemasan', label: 'Harga per kemasan', type: 'money', hint: 'Dipakai sebagai biaya bahan di HPP paket' },
          { key: 'stokAwalKemasan', label: 'Total kemasan dibeli', type: 'number', hint: 'Akumulasi seluruh pembelian' },
          { key: 'minStokKemasan', label: 'Batas minimum', type: 'number', suffix: 'kemasan' },
          { key: 'keterangan', label: 'Keterangan', type: 'textarea', wide: true }
        ]}
        newItem={() => ({
          id: `stk-${Date.now()}`,
          namaItem: '',
          kategori: 'Thermal Sticker',
          kemasan: 'Roll',
          isiPerKemasan: 450,
          satuanIsi: 'stiker',
          hargaBeliPerKemasan: 45_000,
          stokAwalKemasan: 0,
          minStokKemasan: 2,
          keterangan: ''
        })}
        onChange={onChange}
      />

      <Modal
        open={!!restock}
        onClose={() => setRestock(null)}
        size="sm"
        title="Restok"
        accent={restock?.namaItem}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRestock(null)}>
              Batal
            </Button>
            <Button variant="primary" onClick={confirmRestock}>
              Tambah stok
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Jumlah">{id => <NumberInput id={id} value={qty} onValueChange={setQty} suffix={restock?.kemasan.toLowerCase()} />}</Field>
            <Field label="Harga per kemasan">{id => <MoneyInput id={id} value={price} onValueChange={setPrice} />}</Field>
          </div>
          <Switch checked={logExpense} onChange={setLogExpense} label={`Catat sebagai pengeluaran · ${formatCurrencyIDR(qty * price)}`} description="Masuk kas keluar sebagai pembelian stok (bukan overhead)" />
        </div>
      </Modal>
    </div>
  );
};
