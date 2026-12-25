import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Card, CardHeader, EmptyState } from '../../components/ui/Card';
import { Button, IconButton } from '../../components/ui/Button';
import { Column, DataTable } from '../../components/ui/DataTable';
import { Field, Input, MoneyInput, NumberInput, Select, Switch, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useFeedback } from '../../components/ui/Feedback';
import type { LucideIcon } from 'lucide-react';

export interface FieldDef<T> {
  key: keyof T & string;
  label: string;
  type: 'text' | 'money' | 'number' | 'select' | 'textarea' | 'switch';
  options?: string[];
  suffix?: string;
  hint?: string;
  /** Spans both form columns */
  wide?: boolean;
  required?: boolean;
}

interface MasterTableProps<T extends { id: string }> {
  title: string;
  accent?: string;
  description?: React.ReactNode;
  icon: LucideIcon;
  itemLabel: string;
  rows: T[];
  columns: Column<T>[];
  fields: FieldDef<T>[];
  newItem: () => T;
  /** Derive computed fields before saving (e.g. totals) */
  normalize?: (item: T) => T;
  onChange: (rows: T[]) => void;
  /** Return a reason to show in the delete confirmation (e.g. used by calculations) */
  deleteWarning?: (row: T) => string | undefined;
  actions?: React.ReactNode;
  rowActions?: (row: T) => React.ReactNode;
}

/** Card with a table, add/edit modal and delete confirmation — shared by every Master Data list */
export function MasterTable<T extends { id: string }>({
  title,
  accent,
  description,
  icon,
  itemLabel,
  rows,
  columns,
  fields,
  newItem,
  normalize = x => x,
  onChange,
  deleteWarning,
  actions,
  rowActions
}: MasterTableProps<T>) {
  const { toast, confirm } = useFeedback();
  const [editing, setEditing] = useState<T | null>(null);
  const isNew = editing ? !rows.some(r => r.id === editing.id) : false;

  const save = () => {
    if (!editing) return;
    const missing = fields.find(f => f.required && !String(editing[f.key] ?? '').trim());
    if (missing) {
      toast(`${missing.label} wajib diisi`, 'error');
      return;
    }
    const item = normalize(editing);
    onChange(isNew ? [...rows, item] : rows.map(r => (r.id === item.id ? item : r)));
    toast(isNew ? `${itemLabel} ditambahkan` : `${itemLabel} diperbarui`);
    setEditing(null);
  };

  const remove = async (row: T) => {
    const warning = deleteWarning?.(row);
    const ok = await confirm({ title: `Hapus ${itemLabel.toLowerCase()} ini?`, message: warning || 'Data akan dihapus dari master data.', confirmLabel: 'Hapus', danger: true });
    if (!ok) return;
    onChange(rows.filter(r => r.id !== row.id));
    toast(`${itemLabel} dihapus`);
  };

  const nameOf = (row: T) => String(row[fields[0]?.key] ?? '') || itemLabel.toLowerCase();

  const allColumns: Column<T>[] = [
    ...columns,
    {
      key: '__actions',
      header: '',
      align: 'right',
      className: 'w-28',
      render: row => (
        <div className="flex justify-end" onClick={e => e.stopPropagation()}>
          {rowActions?.(row)}
          <IconButton icon={Pencil} label={`Ubah ${nameOf(row)}`} onClick={() => setEditing({ ...row })} />
          <IconButton icon={Trash2} label={`Hapus ${nameOf(row)}`} tone="danger" onClick={() => remove(row)} />
        </div>
      )
    }
  ];

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title={title}
        accent={accent}
        description={description}
        actions={
          <>
            {actions}
            <Button size="sm" variant="primary" icon={Plus} onClick={() => setEditing(newItem())}>
              Tambah
            </Button>
          </>
        }
      />
      {rows.length === 0 ? (
        <EmptyState icon={icon} title="Belum ada" accent={`${itemLabel.toLowerCase()}.`} compact />
      ) : (
        <DataTable columns={allColumns} rows={rows} rowKey={r => r.id} onRowClick={r => setEditing({ ...r })} />
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={isNew ? 'Tambah' : 'Ubah'}
        accent={itemLabel.toLowerCase()}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Batal
            </Button>
            <Button variant="primary" onClick={save}>
              Simpan
            </Button>
          </>
        }
      >
        {editing && <FormFields fields={fields} value={editing} onChange={setEditing} />}
      </Modal>
    </Card>
  );
}

function FormFields<T>({ fields, value, onChange }: { fields: FieldDef<T>[]; value: T; onChange: (v: T) => void }) {
  const set = (key: keyof T, v: unknown) => onChange({ ...value, [key]: v });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map(f => {
        const v = value[f.key] as unknown;
        if (f.type === 'switch') {
          return (
            <div key={f.key} className="sm:col-span-2">
              <Switch checked={Boolean(v)} onChange={on => set(f.key, on)} label={f.label} description={f.hint} />
            </div>
          );
        }
        return (
          <Field key={f.key} label={f.label} hint={f.hint} className={f.wide ? 'sm:col-span-2' : ''}>
            {id =>
              f.type === 'money' ? (
                <MoneyInput id={id} value={Number(v) || 0} onValueChange={n => set(f.key, n)} />
              ) : f.type === 'number' ? (
                <NumberInput id={id} value={Number(v) || 0} onValueChange={n => set(f.key, n)} suffix={f.suffix} />
              ) : f.type === 'select' ? (
                <Select id={id} value={String(v ?? '')} onChange={e => set(f.key, e.target.value)}>
                  {(f.options || []).map(o => (
                    <option key={o}>{o}</option>
                  ))}
                </Select>
              ) : f.type === 'textarea' ? (
                <Textarea id={id} rows={2} value={String(v ?? '')} onChange={e => set(f.key, e.target.value)} />
              ) : (
                <Input id={id} value={String(v ?? '')} onChange={e => set(f.key, e.target.value)} />
              )
            }
          </Field>
        );
      })}
    </div>
  );
}
