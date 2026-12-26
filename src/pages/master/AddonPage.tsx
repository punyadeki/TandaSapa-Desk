import React from 'react';
import { Layers } from 'lucide-react';
import { MasterAddon } from '../../types';
import { Num } from '../../components/ui/DataTable';
import { MasterTable } from '../../features/master/MasterTable';
import { formatCurrencyIDR } from '../../utils/formatters';

/** Ids the editor & invoice look up directly (quota, RSVP, device, overtime, manual call, RSVP standalone) */
const CORE_IDS = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a10', 'a11'];

/** Item yang HPP-nya diambil dari tabel ini */
const HPP_IDS = ['a4', 'a7'];

export const AddonPage: React.FC<{ addons: MasterAddon[]; onChange: (list: MasterAddon[]) => void }> = ({ addons, onChange }) => {

  return (
    <MasterTable<MasterAddon>
      title="Add-on"
      accent="& tarif"
      description="Harga jual dipakai otomatis di editor project & invoice. HPP di sini hanya dipakai untuk extra device dan manual call; kuota, RSVP dan lembur dihitung dari biaya per tamu dan rate card kru."
      icon={Layers}
      itemLabel="Add-on"
      rows={addons}
      columns={[
        {
          key: 'item',
          header: 'Item',
          className: 'min-w-[260px]',
          render: a => (
            <div>
              <p className="text-sm text-zinc-900">{a.item}</p>
              {a.keterangan && <p className="max-w-lg text-[11px] leading-snug text-zinc-400">{a.keterangan}</p>}
            </div>
          )
        },
        { key: 'satuan', header: 'Satuan', render: a => <span className="text-xs text-zinc-500">{a.satuan || '—'}</span> },
        { key: 'price', header: 'Harga jual', align: 'right', render: a => <Num>{a.basePrice ? formatCurrencyIDR(a.basePrice) : 'Sesuai lokasi'}</Num> },
        { key: 'hpp', header: 'HPP', align: 'right', render: a => (HPP_IDS.includes(a.id) ? <Num>{formatCurrencyIDR(a.hppPrice)}</Num> : <Num tone="muted">Otomatis</Num>) },
        {
          key: 'margin',
          header: 'Margin',
          align: 'right',
          render: a => (HPP_IDS.includes(a.id) && a.basePrice > 0 && a.hppPrice ? <Num>{Math.round(((a.basePrice - a.hppPrice) / a.basePrice) * 100)}%</Num> : <Num tone="muted">—</Num>)
        }
      ]}
      fields={[
        { key: 'item', label: 'Nama item', type: 'text', wide: true, required: true },
        { key: 'basePrice', label: 'Harga jual', type: 'money' },
        { key: 'hppPrice', label: 'HPP per satuan', type: 'money' },
        { key: 'satuan', label: 'Satuan', type: 'text', hint: 'mis. per 50 tamu, per jam' },
        { key: 'keterangan', label: 'Keterangan', type: 'textarea', wide: true }
      ]}
      newItem={() => ({ id: `addon-${Date.now()}`, item: '', keterangan: '', basePrice: 0, hppPrice: 0, satuan: 'per event' })}
      onChange={onChange}
      deleteWarning={a => (CORE_IDS.includes(a.id) ? 'Add-on ini dipakai otomatis oleh editor project. Bila dihapus, editor kembali ke harga pricelist bawaan.' : undefined)}
    />
  );
};
