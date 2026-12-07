'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { createAddOn, listAddOns, updateAddOn } from '@/lib/admin-api';
import type { AddOn } from '@/lib/admin-types';
import { describeData, formatMoney } from '@/lib/format';
import { cleanAmountInput } from '@/lib/input';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

function AddOnForm({ addOn, onClose }: { addOn: AddOn | null; onClose: () => void }) {
  const t = useTranslations('Admin.addons');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [f, setF] = useState({
    code: addOn?.code ?? '',
    name: addOn?.name ?? '',
    price: addOn?.price ?? '',
    gib: addOn?.extraMiB ? String(addOn.extraMiB / 1024) : '',
    hours: addOn?.extraSeconds ? String(addOn.extraSeconds / 3600) : '',
  });
  const [bad, setBad] = useState(false);
  const gib = f.gib.trim() === '' ? null : Number(f.gib.replace(',', '.'));
  const hours = f.hours.trim() === '' ? null : Number(f.hours.replace(',', '.'));
  const extraMiB = gib === null ? null : Math.round(gib * 1024);
  const extraSeconds = hours === null ? null : Math.round(hours * 3600);
  const valid =
    f.name.trim() !== '' && /^\d{1,10}(\.\d{1,2})?$/.test(f.price) && (addOn !== null || /^[A-Za-z0-9_-]{2,32}$/.test(f.code)) &&
    (extraMiB !== null || extraSeconds !== null) && (extraMiB === null || extraMiB >= 1) && (extraSeconds === null || extraSeconds >= 60) &&
    !Number.isNaN(extraMiB ?? 0) && !Number.isNaN(extraSeconds ?? 0);
  const save = useMutation({
    mutationFn: () => (addOn ? updateAddOn(addOn.id, { name: f.name.trim(), price: f.price, extraMiB, extraSeconds }) : createAddOn({ tenantId, code: f.code, name: f.name.trim(), price: f.price, extraMiB, extraSeconds })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['addons'] });
      onClose();
    },
  });
  return (
    <Modal title={addOn ? t('edit') : t('create')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (!valid) setBad(true); else save.mutate(); }}>
        <TextField label={t('code')} ltr disabled={!!addOn} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) })} />
        <TextField label={t('name')} maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <TextField label={t('price')} hint="SDG" inputMode="decimal" ltr value={f.price} onChange={(e) => setF({ ...f, price: cleanAmountInput(e.target.value) })} />
        <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('giveOne')}</p>
        <div className="grid grid-cols-2 gap-3">
          <TextField label={t('extraData')} inputMode="decimal" ltr value={f.gib} onChange={(e) => setF({ ...f, gib: cleanAmountInput(e.target.value) })} />
          <TextField label={t('extraTime')} inputMode="decimal" ltr value={f.hours} onChange={(e) => setF({ ...f, hours: cleanAmountInput(e.target.value) })} />
        </div>
        {bad && !valid && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{t('invalid')}</p>}
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function AddOns() {
  const t = useTranslations('Admin.addons');
  const u = useTranslations('Admin.units');
  const locale = useLocale();
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [editing, setEditing] = useState<AddOn | 'new' | null>(null);
  const q = useQuery({ queryKey: ['addons', tenantId], queryFn: () => listAddOns(tenantId) });
  const toggle = useMutation({ mutationFn: (a: AddOn) => updateAddOn(a.id, { isActive: !a.isActive }), onSuccess: () => void qc.invalidateQueries({ queryKey: ['addons'] }) });
  const gives = (a: AddOn) => {
    const parts: string[] = [];
    if (a.extraMiB) { const d = describeData(a.extraMiB); parts.push(u(d.unit, { value: d.value })); }
    if (a.extraSeconds) parts.push(u('hours', { count: Math.round((a.extraSeconds / 3600) * 10) / 10 }));
    return parts.join(' + ');
  };
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={<Button onClick={() => setEditing('new')}>{t('create')}</Button>} />
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} hint={t('emptyHint')} />}
      <ul className="flex flex-col gap-2">
        {q.data?.map((a) => (
          <li key={a.id}>
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{a.name} <bdi dir="ltr" className="font-mono text-sm text-zinc-500">{a.code}</bdi></p>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{gives(a)}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-lg font-semibold">{formatMoney(a.price, locale)}</span>
                {!a.isActive && <Badge tone="warn">{t('inactive')}</Badge>}
                <Button variant="secondary" onClick={() => setEditing(a)}>{t('editShort')}</Button>
                <Button variant="secondary" onClick={() => toggle.mutate(a)} disabled={toggle.isPending}>{a.isActive ? t('turnOff') : t('turnOn')}</Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      <InlineError error={toggle.error} />
      {editing && <AddOnForm addOn={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

export function AddOnsScreen() {
  return (
    <NeedsTenant>
      <AddOns />
    </NeedsTenant>
  );
}
