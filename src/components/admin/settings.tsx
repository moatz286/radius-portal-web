'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { changePassword, getPaymentSettings, listUsers, updatePaymentSettings } from '@/lib/admin-api';
import { groupAccount } from '@/lib/format';
import type { PaymentSettings } from '@/lib/admin-types';
import { formatDateTime } from '@/lib/khartoum';
import { parseInteger } from '@/lib/input';
import { toWesternDigits } from '@/lib/trx';
import { Badge, Button, Card, TextField } from '@/components/ui/ui';
import { ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { useScope } from './auth';
import { NeedsTenant } from './shell';
import { RemindersCard } from './settings-reminders';
import { TelegramCard } from './settings-telegram';
import { StaffRolesCard, UserRole } from './settings-roles';
import { GatewayCard } from './settings-gateway';
import { CustomerAppCard, GroupsCard, SubscriberPolicyCard } from './settings-subscribers';

export function PaymentSettingsCard() {
  const t = useTranslations('Admin.settings');
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['payment-settings', tenantId], queryFn: () => getPaymentSettings(tenantId) });
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t('payment')}</h2>
      {q.isPending && <LoadingBlock rows={2} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && <PaymentForm data={q.data} tenantId={tenantId} />}
    </Card>
  );
}

function PaymentForm({ data, tenantId }: { data: PaymentSettings; tenantId: string | undefined }) {
  const t = useTranslations('Admin.settings');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const [account, setAccount] = useState(data.toAccount ? groupAccount(data.toAccount) : '');
  const [title, setTitle] = useState(data.accountTitle ?? '');
  const [auto, setAuto] = useState(!!data.autoSettleExactMatches);
  const [ttl, setTtl] = useState(String(data.referenceTtlMinutes ?? 60));
  const [saved, setSaved] = useState(false);
  const minutes = parseInteger(ttl);
  const accountOk = /^[\d\s]{8,30}$/.test(account);
  const valid = accountOk && title.trim() && minutes >= 15 && minutes <= 7 * 24 * 60;
  const save = useMutation({
    mutationFn: () => updatePaymentSettings({ tenantId, toAccount: account.trim(), accountTitle: title.trim(), autoSettleExactMatches: auto, referenceTtlMinutes: minutes }),
    onSuccess: () => {
      setSaved(true);
      void qc.invalidateQueries({ queryKey: ['payment-settings'] });
    },
  });
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); setSaved(false); if (valid) save.mutate(); }}>
      <TextField label={t('account')} hint={t('accountHint')} inputMode="numeric" ltr value={account} onChange={(e) => { setSaved(false); setAccount(toWesternDigits(e.target.value).replace(/[^\d\s]/g, '').slice(0, 30)); }} error={account && !accountOk ? t('accountHint') : null} />
      <TextField label={t('accountTitle')} value={title} maxLength={120} onChange={(e) => { setSaved(false); setTitle(e.target.value); }} />
      <TextField label={t('ttl')} hint={t('ttlHint')} inputMode="numeric" ltr value={ttl} onChange={(e) => { setSaved(false); setTtl(e.target.value); }} error={ttl && !(minutes >= 15 && minutes <= 10080) ? t('ttlHint') : null} />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={auto} onChange={(e) => { setSaved(false); setAuto(e.target.checked); }} className="mt-1 h-5 w-5" />
        <span>
          <span className="font-medium">{t('auto')}</span>
          <span className="block text-xs text-zinc-600 dark:text-zinc-400">{t('autoHint')}</span>
        </span>
      </label>
      <InlineError error={save.error} />
      {saved && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{t('saved')}</p>}
      <Button type="submit" disabled={!valid || save.isPending} className="self-start">{tc('actions.save')}</Button>
    </form>
  );
}

export function UsersCard() {
  const t = useTranslations('Admin.settings');
  const tr = useTranslations('Admin.roles');
  const locale = useLocale();
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['users', tenantId], queryFn: () => listUsers(tenantId) });
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t('users')}</h2>
      {q.isPending && <LoadingBlock rows={2} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      <ul className="flex flex-col gap-2">
        {q.data?.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-2 first:border-0 first:pt-0 dark:border-zinc-800">
            <div>
              <p dir="ltr" className="text-start text-sm font-medium">{u.email}</p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">{tr(u.role)} · {t('lastLogin')}: {u.lastLoginAt ? formatDateTime(u.lastLoginAt, locale) : t('never')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <UserRole user={u} />
              {!u.isActive && <Badge tone="bad">{t('disabled')}</Badge>}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function PasswordCard() {
  const t = useTranslations('Admin.settings');
  const tc = useTranslations('Admin');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [done, setDone] = useState(false);
  const change = useMutation({ mutationFn: () => changePassword(current, next), onSuccess: () => { setDone(true); setCurrent(''); setNext(''); } });
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t('password')}</h2>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); setDone(false); if (current && next.length >= 12) change.mutate(); }}>
        <TextField label={t('currentPassword')} type="password" ltr autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        <TextField label={t('newPassword')} hint={t('passwordHint')} type="password" ltr autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} error={next && next.length < 12 ? t('passwordHint') : null} />
        <InlineError error={change.error} />
        {done && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{t('passwordChanged')}</p>}
        <Button type="submit" disabled={change.isPending || !current || next.length < 12} className="self-start">{tc('actions.save')}</Button>
      </form>
    </Card>
  );
}

/**
 * A provider's administrator sees the subscriber policies and their own password. Everything else about the provider
 * (payment details, groups, the customer app, reminders, staff) is set by the platform owner, who picks the provider.
 */
export function SettingsScreen() {
  const t = useTranslations('Admin.settings');
  const { user } = useScope();
  const owner = user.role === 'SUPER_ADMIN';
  return (
    <>
      <PageHeader title={t('title')} />
      <NeedsTenant>
        {owner && <PaymentSettingsCard />}
        {owner && <GatewayCard />}
        <SubscriberPolicyCard />
        {owner && (
          <>
            <GroupsCard />
            <CustomerAppCard />
            <RemindersCard />
            <TelegramCard />
            <UsersCard />
            <StaffRolesCard />
          </>
        )}
      </NeedsTenant>
      <PasswordCard />
    </>
  );
}
