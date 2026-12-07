'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { getCustomerApp, getSubscriberPolicy, updateCustomerApp, updateSubscriberPolicy } from '@/lib/admin-api';
import type { CustomerAppSettings, SubscriberPolicy } from '@/lib/admin-types';
import { parseInteger } from '@/lib/input';
import { ErrorState, InlineError, LoadingBlock } from '@/components/ui/states';
import { Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';

function PolicyForm({ data, tenantId }: { data: SubscriberPolicy; tenantId: string | undefined }) {
  const t = useTranslations('Admin.settings.policies');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const [hour, setHour] = useState(data.expiryHour === null ? '' : String(data.expiryHour));
  const [stop, setStop] = useState(data.stopDebtors.enabled);
  const [days, setDays] = useState(String(data.stopDebtors.afterDays));
  const [del, setDel] = useState(data.deleteExpired.enabled);
  const [months, setMonths] = useState(String(data.deleteExpired.afterMonths));
  const [preview, setPreview] = useState(data.preview ?? null);
  const [saved, setSaved] = useState(false);
  const d = parseInteger(days);
  const m = parseInteger(months);
  const valid = d >= 1 && d <= 60 && m >= 1 && m <= 24;
  const touch = <T,>(set: (v: T) => void) => (v: T) => {
    setSaved(false);
    set(v);
  };
  const save = useMutation({
    mutationFn: () => updateSubscriberPolicy({ tenantId, expiryHour: hour === '' ? null : Number(hour), stopDebtors: { enabled: stop, afterDays: d }, deleteExpired: { enabled: del, afterMonths: m } }),
    onSuccess: (r) => {
      setSaved(true);
      setPreview(r.preview ?? null);
      void qc.invalidateQueries({ queryKey: ['subscriber-policy'] });
    },
  });
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); setSaved(false); if (valid) save.mutate(); }}>
      <SelectField label={t('expiryHour')} hint={t('expiryHourHint')} value={hour} onChange={(e) => touch(setHour)(e.target.value)}>
        <option value="">{t('exactMinute')}</option>
        {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{`${String(h).padStart(2, '0')}:00`}</option>)}
      </SelectField>
      <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={stop} onChange={(e) => touch(setStop)(e.target.checked)} className="h-5 w-5" />
          {t('stopDebtors')}
        </label>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('stopDebtorsHint')}</p>
        <TextField label={t('afterDays')} inputMode="numeric" ltr value={days} onChange={(e) => touch(setDays)(e.target.value)} error={days && !(d >= 1 && d <= 60) ? t('range', { min: 1, max: 60 }) : null} />
        {preview && stop && <p className="text-sm font-medium">{t('wouldSuspend', { count: preview.wouldSuspend })}</p>}
      </div>
      <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={del} onChange={(e) => touch(setDel)(e.target.checked)} className="h-5 w-5" />
          {t('deleteExpired')}
        </label>
        <p className="text-xs font-medium text-red-700 dark:text-red-400">{t('deleteExpiredHint')}</p>
        <TextField label={t('afterMonths')} inputMode="numeric" ltr value={months} onChange={(e) => touch(setMonths)(e.target.value)} error={months && !(m >= 1 && m <= 24) ? t('range', { min: 1, max: 24 }) : null} />
        {preview && del && <p className="text-sm font-medium">{t('wouldDelete', { count: preview.wouldDelete })}</p>}
      </div>
      <InlineError error={save.error} />
      {saved && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{t('saved')}</p>}
      <Button type="submit" disabled={!valid || save.isPending} className="self-start">{tc('actions.save')}</Button>
    </form>
  );
}

export function SubscriberPolicyCard() {
  const t = useTranslations('Admin.settings.policies');
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['subscriber-policy', tenantId], queryFn: () => getSubscriberPolicy(tenantId) });
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      {q.isPending && <LoadingBlock rows={2} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && <PolicyForm data={q.data} tenantId={tenantId} />}
    </Card>
  );
}

const APP_FLAGS = ['viewUsage', 'viewLedger', 'renew', 'buyAddOns', 'changePassword'] as const;

function CustomerAppForm({ data, tenantId }: { data: CustomerAppSettings; tenantId: string | undefined }) {
  const t = useTranslations('Admin.settings.customerApp');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const [f, setF] = useState(data);
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: () => updateCustomerApp({ ...f, tenantId }),
    onSuccess: () => {
      setSaved(true);
      void qc.invalidateQueries({ queryKey: ['customer-app'] });
    },
  });
  const set = (k: keyof CustomerAppSettings, v: boolean) => {
    setSaved(false);
    setF((s) => ({ ...s, [k]: v }));
  };
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={f.enabled} onChange={(e) => set('enabled', e.target.checked)} className="h-5 w-5" />
        {t('enabled')}
      </label>
      {f.enabled && APP_FLAGS.map((k) => (
        <label key={k} className="ms-6 flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={f[k]} onChange={(e) => set(k, e.target.checked)} className="h-5 w-5" />
          {t(k)}
        </label>
      ))}
      <InlineError error={save.error} />
      {saved && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{t('saved')}</p>}
      <Button type="submit" disabled={save.isPending} className="self-start">{tc('actions.save')}</Button>
    </form>
  );
}

export function CustomerAppCard() {
  const t = useTranslations('Admin.settings.customerApp');
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['customer-app', tenantId], queryFn: () => getCustomerApp(tenantId) });
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('hint')}</p>
      {q.isPending && <LoadingBlock rows={2} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && <CustomerAppForm data={q.data} tenantId={tenantId} />}
    </Card>
  );
}
