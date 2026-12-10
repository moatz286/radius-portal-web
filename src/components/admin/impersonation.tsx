'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { exitImpersonation, listUsers, startImpersonation } from '@/lib/admin-api';
import type { AuthUser, Tenant } from '@/lib/admin-types';
import { Modal } from '@/components/ui/modal';
import { InlineError } from '@/components/ui/states';
import { Button, SelectField, TextField } from '@/components/ui/ui';

/** The owner chooses why, and whether the session may change anything (it may not, by default). */
export function ImpersonateModal({ tn, onClose }: { tn: Tenant; onClose: () => void }) {
  const t = useTranslations('Admin.impersonate');
  const tc = useTranslations('Admin');
  const locale = useLocale();
  const [reason, setReason] = useState('');
  const [allowChanges, setAllowChanges] = useState(false);
  const [userId, setUserId] = useState('');
  const users = useQuery({ queryKey: ['users', tn.id], queryFn: () => listUsers(tn.id) });
  const choices = (users.data ?? []).filter((u) => u.isActive && u.role !== 'SUPER_ADMIN');
  const start = useMutation({
    mutationFn: () => startImpersonation({ tenantId: tn.id, userId: userId || undefined, reason: reason.trim(), allowChanges }),
    // A full load: every screen starts again as the provider's administrator.
    onSuccess: () => window.location.replace(`/${locale}`),
  });
  return (
    <Modal title={t('title', { name: tn.name })} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (reason.trim().length >= 5) start.mutate(); }}>
        <p className="text-sm">{t('intro')}</p>
        <SelectField label={t('as')} value={userId} onChange={(e) => setUserId(e.target.value)}>
          <option value="">{t('mainAdmin')}</option>
          {choices.map((u) => <option key={u.id} value={u.id}>{u.email} ({u.role})</option>)}
        </SelectField>
        <TextField label={t('reason')} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={allowChanges} onChange={(e) => setAllowChanges(e.target.checked)} />
          {t('allowChanges')}
        </label>
        <InlineError error={start.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={reason.trim().length < 5 || start.isPending}>{t('start')}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Shown on every page while the owner works as someone else. */
export function ImpersonationBanner({ user }: { user: AuthUser }) {
  const t = useTranslations('Admin.impersonate');
  const locale = useLocale();
  const exit = useMutation({ mutationFn: exitImpersonation, onSettled: () => window.location.replace(`/${locale}`) });
  if (!user.impersonatedBy) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400 bg-amber-50 p-3 text-sm font-medium dark:border-amber-700 dark:bg-amber-950">
      <span>{t(user.readOnly ? 'bannerReadOnly' : 'bannerChanges', { email: user.email })}</span>
      <Button variant="secondary" onClick={() => exit.mutate()} disabled={exit.isPending}>{t('exit')}</Button>
    </div>
  );
}
