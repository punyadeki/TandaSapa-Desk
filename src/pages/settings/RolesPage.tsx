import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { AppFeature, AppUser, RoleConfig } from '../../types';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button, IconButton } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useFeedback } from '../../components/ui/Feedback';
import { LOCKED_ROLES } from '../../utils/permissions';

export const FEATURE_GROUPS: { label: string; items: { id: AppFeature; label: string }[] }[] = [
  {
    label: 'Operasional',
    items: [
      { id: 'view_spreadsheet', label: 'Project' },
      { id: 'view_timeline', label: 'Jadwal · timeline & kalender' },
      { id: 'view_sop', label: 'Jadwal · checklist SOP' },
      { id: 'view_invoice', label: 'Invoice' }
    ]
  },
  {
    label: 'Keuangan',
    items: [
      { id: 'view_financial_reports', label: 'Laporan, alokasi & founder' },
      { id: 'view_log_ops', label: 'Pengeluaran' },
      { id: 'view_crew_payroll', label: 'Honor kru' },
      { id: 'view_cashflow_escrow', label: 'Rekening & escrow' },
      { id: 'view_feasibility', label: 'Kelayakan' }
    ]
  },
  {
    label: 'Admin',
    items: [
      { id: 'view_master_data', label: 'Master data' },
      { id: 'view_settings', label: 'Pengaturan' },
      { id: 'view_audit_trail', label: 'Audit trail' },
      { id: 'delete_row', label: 'Menghapus data' }
    ]
  }
];

interface RolesPageProps {
  roles: RoleConfig[];
  users: AppUser[];
  /** manage_users — the rules refuse role changes from anyone else */
  canManage: boolean;
  onUpdate: (role: RoleConfig) => void;
  onAdd: (role: RoleConfig) => void;
  onDelete: (id: string) => void;
}

export const RolesPage: React.FC<RolesPageProps> = ({ roles, users, canManage, onUpdate, onAdd, onDelete }) => {
  const { toast, confirm } = useFeedback();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');

  const toggle = (role: RoleConfig, feature: AppFeature) => {
    const has = role.permissions.includes(feature);
    onUpdate({ ...role, permissions: has ? role.permissions.filter(p => p !== feature) : [...role.permissions, feature] });
  };

  const remove = async (role: RoleConfig) => {
    const holders = users.filter(u => u.role === role.name);
    if (holders.length) {
      toast(`Role dipakai ${holders.map(h => h.name).join(', ')} — pindahkan dulu`, 'error');
      return;
    }
    const ok = await confirm({ title: `Hapus role ${role.name}?`, confirmLabel: 'Hapus', danger: true });
    if (ok) onDelete(role.id);
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Hak akses"
        accent="per role"
        description={
          canManage
            ? 'Centang menu yang boleh dibuka setiap role. Admin selalu punya akses penuh.'
            : 'Hanya Admin yang bisa mengubah hak akses.'
        }
        actions={
          canManage && (
            <Button size="sm" variant="primary" icon={Plus} onClick={() => setAdding(true)}>
              Role baru
            </Button>
          )
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-zinc-100">
              <th className="px-5 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">Menu</th>
              {roles.map(r => (
                <th key={r.id} className="px-3 py-3 text-center">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-900">
                    {r.name}
                    {canManage && !LOCKED_ROLES.includes(r.name) && <IconButton icon={Trash2} label={`Hapus role ${r.name}`} tone="danger" className="!h-6 !w-6" onClick={() => remove(r)} />}
                  </span>
                  <p className="text-[10px] font-normal text-zinc-400">{users.filter(u => u.role === r.name).length} orang</p>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FEATURE_GROUPS.map(g => (
              <React.Fragment key={g.label}>
                <tr>
                  <td colSpan={roles.length + 1} className="px-5 pb-1 pt-5 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                    {g.label}
                  </td>
                </tr>
                {g.items.map(f => (
                  <tr key={f.id} className="border-t border-zinc-100">
                    <td className="px-5 py-2.5 text-zinc-700">{f.label}</td>
                    {roles.map(r => {
                      const locked = LOCKED_ROLES.includes(r.name);
                      const on = locked || r.permissions.includes(f.id);
                      return (
                        <td key={r.id} className="px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={locked || !canManage}
                            onChange={() => toggle(r, f.id)}
                            className="h-4 w-4 cursor-pointer rounded border-zinc-300 accent-zinc-900 disabled:cursor-not-allowed disabled:opacity-50"
                            aria-label={`${r.name}: ${f.label}`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        size="sm"
        title="Role"
        accent="baru"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const clean = name.trim();
                if (!clean || roles.some(r => r.name.toLowerCase() === clean.toLowerCase())) {
                  toast(clean ? 'Nama role sudah ada' : 'Isi nama role', 'error');
                  return;
                }
                onAdd({ id: `role-${Date.now()}`, name: clean, permissions: ['view_dashboard', 'view_spreadsheet', 'view_timeline', 'view_sop'] });
                toast(`Role ${clean} dibuat`);
                setName('');
                setAdding(false);
              }}
            >
              Buat role
            </Button>
          </>
        }
      >
        <Field label="Nama role" hint="mis. Kru lapangan, Finance">
          {id => <Input id={id} value={name} onChange={e => setName(e.target.value)} autoFocus />}
        </Field>
      </Modal>
    </Card>
  );
};
