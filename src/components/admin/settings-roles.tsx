'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { createStaffRole, deleteStaffRole, listPermissions, listStaffRoles, setUserRole, updateStaffRole } from '@/lib/admin-api';
import type { StaffRole, TenantUser } from '@/lib/admin-types';
import { Modal } from '@/components/ui/modal';
import { ErrorState, InlineError, LoadingBlock } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';

function RoleForm({ role, onClose }: { role: StaffRole | null; onClose: () => void }) {
  const t = useTranslations('Admin.settings.roles');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const catalog = useQuery({ queryKey: ['permissions'], queryFn: listPermissions, staleTime: 10 * 60_000 });
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [picked, setPicked] = useState<string[]>(role?.permissions ?? []);
  const save = useMutation({
    mutationFn: () => (role ? updateStaffRole(role.id, { name: name.trim(), description: description.trim() || null, permissions: picked }) : createStaffRole({ tenantId, name: name.trim(), description: description.trim() || undefined, permissions: picked })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['staff-roles'] });
      onClose();
    },
  });
  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  return (
    <Modal title={role ? t('edit') : t('create')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) save.mutate(); }}>
        <TextField label={t('name')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <TextField label={t('description')} value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} />
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium">{t('permissions')}</legend>
          {catalog.isPending && <LoadingBlock rows={1} />}
          {catalog.error && <ErrorState error={catalog.error} onRetry={() => void catalog.refetch()} />}
          {catalog.data?.map((p) => (
            <label key={p.key} className="flex min-h-11 items-start gap-2 text-sm">
              <input type="checkbox" checked={picked.includes(p.key)} onChange={() => toggle(p.key)} className="mt-1 h-5 w-5" />
              <span>
                <span className="block font-medium">{t(`perm.${p.key}` as 'perm.reports.view')}</span>
                <span className="block text-xs text-zinc-600 dark:text-zinc-400">{p.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!name.trim() || save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function RoleRow({ role }: { role: StaffRole }) {
  const t = useTranslations('Admin.settings.roles');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const del = useMutation({
    mutationFn: () => deleteStaffRole(role.id),
    onSuccess: () => {
      setConfirm(false);
      void qc.invalidateQueries({ queryKey: ['staff-roles'] });
    },
  });
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-2 first:border-0 first:pt-0 dark:border-zinc-800">
      <div>
        <p className="text-sm font-medium">{role.name}</p>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('summary', { permissions: role.permissions.length, users: role.users })}{role.description ? ` · ${role.description}` : ''}</p>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setEditing(true)}>{t('edit')}</Button>
        <Button variant="ghost" onClick={() => setConfirm(true)}>{t('delete')}</Button>
      </div>
      {editing && <RoleForm role={role} onClose={() => setEditing(false)} />}
      {confirm && (
        <Modal title={t('delete')} onClose={() => setConfirm(false)} closeLabel={tc('actions.close')}>
          <div className="flex flex-col gap-4">
            <p className="text-sm">{t('deleteBody', { name: role.name })}</p>
            <InlineError error={del.error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirm(false)}>{tc('actions.cancel')}</Button>
              <Button variant="danger" onClick={() => del.mutate()} disabled={del.isPending}>{t('delete')}</Button>
            </div>
          </div>
        </Modal>
      )}
    </li>
  );
}

export function StaffRolesCard() {
  const t = useTranslations('Admin.settings.roles');
  const { tenantId } = useScope();
  const [creating, setCreating] = useState(false);
  const q = useQuery({ queryKey: ['staff-roles', tenantId], queryFn: () => listStaffRoles(tenantId) });
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{t('title')}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('hint')}</p>
        </div>
        <Button variant="secondary" onClick={() => setCreating(true)}>{t('create')}</Button>
      </div>
      {q.isPending && <LoadingBlock rows={1} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('empty')}</p>}
      <ul className="flex flex-col gap-2">{q.data?.map((r) => <RoleRow key={r.id} role={r} />)}</ul>
      {creating && <RoleForm role={null} onClose={() => setCreating(false)} />}
    </Card>
  );
}

/** Which staff role an administrator has (none = everything). Only for administrators; sellers have no role. */
export function UserRole({ user }: { user: TenantUser }) {
  const t = useTranslations('Admin.settings.roles');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const roles = useQuery({ queryKey: ['staff-roles', tenantId], queryFn: () => listStaffRoles(tenantId) });
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(user.staffRoleId ?? '');
  const save = useMutation({
    mutationFn: () => setUserRole(user.id, value || null),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['users'] });
      void qc.invalidateQueries({ queryKey: ['staff-roles'] });
      setOpen(false);
    },
  });
  if (user.role !== 'TENANT_ADMIN') return null;
  const current = roles.data?.find((r) => r.id === user.staffRoleId);
  return (
    <>
      <Badge tone={user.staffRoleId ? 'warn' : 'neutral'}>{user.staffRoleId ? (current?.name ?? t('limited')) : t('everything')}</Badge>
      <Button variant="ghost" onClick={() => setOpen(true)}>{t('changeRole')}</Button>
      {open && (
        <Modal title={t('changeRole')} onClose={() => setOpen(false)} closeLabel={tc('actions.close')}>
          <div className="flex flex-col gap-3">
            <p dir="ltr" className="text-start text-sm font-medium">{user.email}</p>
            <SelectField label={t('role')} hint={t('roleHint')} value={value} onChange={(e) => setValue(e.target.value)}>
              <option value="">{t('everything')}</option>
              {roles.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </SelectField>
            <InlineError error={save.error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>{tc('actions.cancel')}</Button>
              <Button onClick={() => save.mutate()} disabled={save.isPending}>{tc('actions.save')}</Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
