import React, { useState } from 'react';
import { Pencil, Plus, Trash2, Users } from 'lucide-react';
import { AppUser, RoleConfig } from '../../types';
import { Badge, Card, CardHeader, EmptyState } from '../../components/ui/Card';
import { Button, IconButton } from '../../components/ui/Button';
import { Field, Input, Select } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useFeedback } from '../../components/ui/Feedback';

interface UsersPageProps {
  users: AppUser[];
  roles: RoleConfig[];
  currentUser: AppUser;
  /** manage_users — the rules refuse user changes from anyone else */
  canManage: boolean;
  onAdd: (user: AppUser) => void;
  onUpdate: (user: AppUser) => void;
  onDelete: (id: string) => void;
}

const initials = (name: string) =>
  name
    .replace(/[^\p{L}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export const UsersPage: React.FC<UsersPageProps> = ({ users, roles, currentUser, canManage, onAdd, onUpdate, onDelete }) => {
  const { toast, confirm } = useFeedback();
  const [editing, setEditing] = useState<AppUser | null>(null);

  const remove = async (u: AppUser) => {
    const ok = await confirm({ title: `Hapus akun ${u.name}?`, message: `${u.email} tidak bisa login lagi.`, confirmLabel: 'Hapus akun', danger: true });
    if (ok) {
      onDelete(u.id);
      toast('Akun dihapus');
    }
  };

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <CardHeader
          title="Pengguna"
          accent="tim"
          description={`Login sebagai ${currentUser.name} (${currentUser.role}).`}
          actions={
            canManage && (
              <Button
                size="sm"
                variant="primary"
                icon={Plus}
                onClick={() => setEditing({ id: '', email: '', name: '', role: roles.find(r => r.name === 'Editor')?.name || roles[0]?.name || 'Editor', status: 'Active' })}
              >
                Tambah
              </Button>
            )
          }
        />
        {users.length === 0 ? (
          <EmptyState icon={Users} title="Belum ada" accent="pengguna." compact />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {users.map(u => (
              <li key={u.id} className="group flex flex-wrap items-center gap-4 px-5 py-4 md:px-6">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white">{initials(u.name || u.email)}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm text-zinc-900">
                    {u.name}
                    {u.id === currentUser.id && <Badge tone="dark">Kamu</Badge>}
                    {u.status === 'Suspended' && <Badge tone="negative">Nonaktif</Badge>}
                  </p>
                  <p className="text-xs text-zinc-400">{u.email}</p>
                </div>
                <div className="text-right">
                  <Badge tone="outline">{u.role}</Badge>
                  <p className="mt-1 text-[11px] text-zinc-400">{u.lastLogin ? `Login ${u.lastLogin}` : 'Belum pernah login'}</p>
                </div>
                <div className="flex gap-1">
                  {canManage && <IconButton icon={Pencil} label={`Ubah ${u.name}`} onClick={() => setEditing({ ...u })} />}
                  {canManage && u.id !== currentUser.id && <IconButton icon={Trash2} label={`Hapus ${u.name}`} tone="danger" onClick={() => remove(u)} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="text-xs leading-relaxed text-zinc-400">
        Masuk hanya lewat tombol Google, tanpa password. Isi email dengan alamat akun Google orangnya: begitu disimpan dan berstatus aktif, dia bisa langsung masuk.
      </p>

      <UserForm
        user={editing}
        roles={roles}
        users={users}
        onClose={() => setEditing(null)}
        onSubmit={(u, isNew) => {
          if (isNew) {
            onAdd(u);
            toast(`Akun ${u.name} dibuat`);
          } else {
            onUpdate(u);
            toast('Akun diperbarui');
          }
          setEditing(null);
        }}
      />
    </div>
  );
};

const UserForm: React.FC<{ user: AppUser | null; roles: RoleConfig[]; users: AppUser[]; onClose: () => void; onSubmit: (u: AppUser, isNew: boolean) => void }> = ({ user, roles, users, onClose, onSubmit }) => {
  const { toast } = useFeedback();
  const [draft, setDraft] = useState<AppUser | null>(user);
  React.useEffect(() => {
    setDraft(user);
  }, [user]);
  if (!draft) return <Modal open={false} onClose={onClose}>{null}</Modal>;
  const isNew = !draft.id;

  const submit = () => {
    if (!draft.name.trim() || !/\S+@\S+\.\S+/.test(draft.email)) {
      toast('Isi nama dan email yang valid', 'error');
      return;
    }
    if (users.some(u => u.email.toLowerCase() === draft.email.toLowerCase() && u.id !== draft.id)) {
      toast('Email sudah dipakai akun lain', 'error');
      return;
    }
    onSubmit({ ...draft, id: draft.id || `user-${Date.now()}`, email: draft.email.trim().toLowerCase(), ...(isNew ? { createdAt: new Date().toISOString() } : {}) }, isNew);
  };

  return (
    <Modal
      open={!!user}
      onClose={onClose}
      title={isNew ? 'Tambah' : 'Ubah'}
      accent="pengguna"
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
        <Field label="Nama">{id => <Input id={id} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} autoFocus />}</Field>
        <Field label="Email akun Google">{id => <Input id={id} type="email" value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })} />}</Field>
        <Field label="Role">
          {id => (
            <Select id={id} value={draft.role} onChange={e => setDraft({ ...draft, role: e.target.value })}>
              {roles.map(r => (
                <option key={r.id}>{r.name}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Status">
          {id => (
            <Select id={id} value={draft.status || 'Active'} onChange={e => setDraft({ ...draft, status: e.target.value as AppUser['status'] })}>
              <option value="Active">Aktif</option>
              <option value="Suspended">Nonaktif</option>
            </Select>
          )}
        </Field>
      </div>
    </Modal>
  );
};
