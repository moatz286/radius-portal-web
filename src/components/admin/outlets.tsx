'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { createOutlet, deleteOutlet, listOutlets, updateOutlet } from '@/lib/admin-api';
import type { Outlet } from '@/lib/admin-types';
import { formatMoney } from '@/lib/format';
import { toWesternDigits } from '@/lib/trx';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

function OutletForm({ outlet, onClose }: { outlet?: Outlet; onClose: () => void }) {
  const t = useTranslations('Admin.outlets');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [name, setName] = useState(outlet?.name ?? '');
  const [phone, setPhone] = useState(outlet?.phone ?? '');
  const [address, setAddress] = useState(outlet?.address ?? '');
  const [notes, setNotes] = useState(outlet?.notes ?? '');
  const save = useMutation({
    mutationFn: () =>
      outlet
        ? updateOutlet(outlet.id, { name: name.trim(), phone: phone.trim() || null, address: address.trim() || null, notes: notes.trim() || null })
        : createOutlet({ tenantId, name: name.trim(), phone: phone.trim() || undefined, address: address.trim() || undefined, notes: notes.trim() || undefined }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['outlets'] });
      onClose();
    },
  });
  return (
    <Modal title={outlet ? t('edit') : t('create')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) save.mutate(); }}>
        <TextField label={t('name')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <TextField label={t('phone')} type="tel" ltr value={phone} maxLength={30} onChange={(e) => setPhone(toWesternDigits(e.target.value))} />
        <TextField label={t('address')} value={address} maxLength={200} onChange={(e) => setAddress(e.target.value)} />
        <TextField label={t('notes')} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!name.trim() || save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Row({ o, onEdit }: { o: Outlet; onEdit: () => void }) {
  const t = useTranslations('Admin.outlets');
  const locale = useLocale();
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['outlets'] });
  const toggle = useMutation({ mutationFn: () => updateOutlet(o.id, { isActive: !o.isActive }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: () => deleteOutlet(o.id), onSuccess: refresh });
  const s = o.stats;
  return (
    <li>
      <Card className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold">{o.name}</p>
            {(o.phone || o.address) && <p className="text-sm text-zinc-600 dark:text-zinc-400">{[o.address, o.phone].filter(Boolean).join(' · ')}</p>}
          </div>
          <Badge tone={o.isActive ? 'good' : 'bad'}>{o.isActive ? t('active') : t('inactive')}</Badge>
        </div>
        {o.notes && <p className="text-sm">{o.notes}</p>}
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm md:grid-cols-5">
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('batches')}</dt><dd className="font-semibold">{s.batches}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('cards')}</dt><dd className="font-semibold">{s.cards}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('used')}</dt><dd>{s.used}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('unused')}</dt><dd>{s.unused}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('usedValue')}</dt><dd>{formatMoney(s.usedValue, locale)} / {formatMoney(s.handedValue, locale)}</dd></div>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onEdit}>{t('edit')}</Button>
          <Button variant="secondary" onClick={() => toggle.mutate()} disabled={toggle.isPending}>{o.isActive ? t('deactivate') : t('activate')}</Button>
          {!confirming && <Button variant="secondary" onClick={() => setConfirming(true)}>{t('delete')}</Button>}
        </div>
        {confirming && (
          <div role="alert" className="flex flex-col gap-2 rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950">
            <p>{t('deleteConfirm', { name: o.name })}</p>
            <div className="flex gap-2">
              <Button variant="danger" onClick={() => remove.mutate()} disabled={remove.isPending}>{t('confirmDelete')}</Button>
              <Button variant="secondary" onClick={() => setConfirming(false)}>{t('keep')}</Button>
            </div>
          </div>
        )}
        <InlineError error={toggle.error ?? remove.error} />
      </Card>
    </li>
  );
}

function Outlets() {
  const t = useTranslations('Admin.outlets');
  const { tenantId } = useScope();
  const [form, setForm] = useState<Outlet | 'new' | null>(null);
  const q = useQuery({ queryKey: ['outlets', tenantId], queryFn: () => listOutlets(tenantId) });
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={<Button onClick={() => setForm('new')}>{t('create')}</Button>} />
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} hint={t('emptyHint')} action={<Button onClick={() => setForm('new')}>{t('create')}</Button>} />}
      <ul className="flex flex-col gap-2">{q.data?.map((o) => <Row key={o.id} o={o} onEdit={() => setForm(o)} />)}</ul>
      {form && <OutletForm outlet={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
    </>
  );
}

export function OutletsScreen() {
  return (
    <NeedsTenant>
      <Outlets />
    </NeedsTenant>
  );
}
