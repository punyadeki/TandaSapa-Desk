import React from 'react';
import { Monitor } from 'lucide-react';
import { CostingParams, MasterPeralatan } from '../../types';
import { Stat, StatGrid } from '../../components/ui/Card';
import { Num } from '../../components/ui/DataTable';
import { MasterTable } from '../../features/master/MasterTable';
import { formatCurrencyIDR } from '../../utils/formatters';

interface EquipmentPageProps {
  items: MasterPeralatan[];
  costingParams: CostingParams;
  onChange: (list: MasterPeralatan[]) => void;
}

export const EquipmentPage: React.FC<EquipmentPageProps> = ({ items, costingParams, onChange }) => {
  const capex = items.reduce((s, i) => s + (Number(i.total) || 0), 0);
  const monthly = items.reduce((s, i) => s + (Number(i.penyusutanPerBulan) || 0), 0);

  return (
    <div className="space-y-6">
      <StatGrid columns={3}>
        <Stat label="Nilai aset" value={formatCurrencyIDR(capex)} hint={`${items.reduce((s, i) => s + (i.qty || 0), 0)} unit`} />
        <Stat label="Penyusutan / bulan" value={formatCurrencyIDR(monthly)} hint="Metode garis lurus" />
        <Stat label="Penyusutan / event" value={formatCurrencyIDR(Math.round(monthly / Math.max(1, costingParams.targetEventsPerMonth)))} hint="Masuk HPP paket yang memakai hardware" />
      </StatGrid>

      <MasterTable<MasterPeralatan>
        title="Peralatan"
        accent="& aset"
        description="Penyusutan dihitung otomatis: total harga ÷ umur ekonomis."
        icon={Monitor}
        itemLabel="Peralatan"
        rows={items}
        columns={[
          {
            key: 'name',
            header: 'Alat',
            className: 'min-w-[220px]',
            render: i => (
              <div>
                <p className="text-sm text-zinc-900">{i.namaAlat}</p>
                {i.keterangan && <p className="text-[11px] text-zinc-400">{i.keterangan}</p>}
              </div>
            )
          },
          { key: 'qty', header: 'Jumlah', align: 'right', render: i => <Num>{`${i.qty} ${i.satuan || ''}`}</Num> },
          { key: 'price', header: 'Harga satuan', align: 'right', render: i => <Num>{formatCurrencyIDR(i.hargaSatuan)}</Num> },
          { key: 'total', header: 'Total', align: 'right', render: i => <Num>{formatCurrencyIDR(i.total)}</Num> },
          { key: 'life', header: 'Umur', align: 'right', render: i => <Num>{`${i.umurEkonomisBulan} bln`}</Num> },
          { key: 'dep', header: 'Susut / bulan', align: 'right', render: i => <Num>{formatCurrencyIDR(i.penyusutanPerBulan)}</Num> }
        ]}
        fields={[
          { key: 'namaAlat', label: 'Nama alat', type: 'text', wide: true, required: true },
          { key: 'qty', label: 'Jumlah', type: 'number' },
          { key: 'satuan', label: 'Satuan', type: 'text' },
          { key: 'hargaSatuan', label: 'Harga satuan', type: 'money' },
          { key: 'umurEkonomisBulan', label: 'Umur ekonomis', type: 'number', suffix: 'bulan' },
          { key: 'keterangan', label: 'Keterangan', type: 'textarea', wide: true }
        ]}
        newItem={() => ({ id: `pe-${Date.now()}`, no: items.length + 1, namaAlat: '', qty: 1, satuan: 'Unit', hargaSatuan: 0, total: 0, umurEkonomisBulan: 36, penyusutanPerBulan: 0, keterangan: '' })}
        normalize={i => {
          const total = (Number(i.qty) || 0) * (Number(i.hargaSatuan) || 0);
          const life = Math.max(1, Number(i.umurEkonomisBulan) || 1);
          return { ...i, total, penyusutanPerBulan: Math.round(total / life) };
        }}
        onChange={onChange}
      />
    </div>
  );
};
