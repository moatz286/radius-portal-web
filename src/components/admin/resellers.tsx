'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { adjustWallet, createReseller, listResellers, updateReseller } from '@/lib/admin-api';
import type { Reseller } from '@/lib/admin-types';
import { formatMoney } from '@/lib/format';
import { cleanAmountInput } from '@/lib/input';
import { toWesternDigits } from '@/lib/trx';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

function CreateForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Admin.resellers');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [credit, setCredit] = useState('0');
  const [discount, setDiscount] = useState('0');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const discountOk = /^\d{1,3}(\.\d{1,2})?$/.test(discount) && Number(discount) <= 100;
  const valid = name.trim() && /^\d{1,12}(\.\d{1,2})?$/.test(credit) && discountOk && /.+@.+\..+/.test(email) && password.length >= 12;
  const make = useMutation({
    mutationFn: () => createReseller({ tenantId, name: name.trim(), phone: phone.trim() || undefined, creditLimit: credit, discountPct: discount, user: { email: email.trim(), password } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['resellers'] });
      onClose();
    },
  });
  return (
    <Modal title={t('create')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) make.mutate(); }}>
        <TextField label={t('name')} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        <TextField label={t('phone')} type="tel" ltr value={phone} maxLength={30} onChange={(e) => setPhone(toWesternDigits(e.target.value))} />
        <TextField label={t('creditLimit')} hint={t('creditHint')} inputMode="decimal" ltr value={credit} onChange={(e) => setCredit(cleanAmountInput(e.target.value))} />
        <TextField label={t('discount')} hint={t('discountHint')} inputMode="decimal" ltr value={discount} onChange={(e) => setDiscount(cleanAmountInput(e.target.value))} error={discount && !discountOk ? t('discountHint') : null} />
        <TextField label={t('loginEmail')} type="email" ltr autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label={t('loginPassword')} hint={t('passwordHint')} type="password" ltr autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={password && password.length < 12 ? t('passwordHint') : null} />
        <InlineError error={make.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!valid || make.isPending}>{t('create')}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Credit or debit a wallet by hand. The same key is kept until the call succeeds, so a retry after a dropped connection never applies twice. */
function AdjustForm({ r, onClose }: { r: Reseller; onClose: () => void }) {
  const t = useTranslations('Admin.resellers');
  const tc = useTranslations('Admin');
  const locale = useLocale();
  const qc = useQueryClient();
  const [direction, setDirection] = useState<'credit' | 'debit'>('credit');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const key = useRef<string>(crypto.randomUUID());
  const amountOk = /^\d{1,12}(\.\d{1,2})?$/.test(amount) && Number(amount) > 0;
  const valid = amountOk && reason.trim().length >= 3;
  const signed = `${direction === 'debit' ? '-' : ''}${amount}`;
  const [confirming, setConfirming] = useState(false);
  const make = useMutation({
    mutationFn: () => adjustWallet(r.id, { amount: signed, reason: reason.trim() }, key.current),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['resellers'] });
      void qc.invalidateQueries({ queryKey: ['transactions'] });
      onClose();
    },
  });
  const change = (fn: () => void) => { fn(); key.current = crypto.randomUUID(); setConfirming(false); };
  return (
    <Modal title={t('adjustTitle', { name: r.name })} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (!valid) return; if (!confirming) setConfirming(true); else make.mutate(); }}>
        <p className="text-sm">{t('balanceNow', { balance: formatMoney(r.balance, locale) })}</p>
        <div role="radiogroup" aria-label={t('direction')} className="grid grid-cols-2 gap-2">
          {(['credit', 'debit'] as const).map((d) => (
            <button key={d} type="button" role="radio" aria-checked={direction === d} onClick={() => change(() => setDirection(d))} className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${direction === d ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950' : 'border-zinc-300 dark:border-zinc-700'}`}>
              {t(d)}
            </button>
          ))}
        </div>
        <TextField label={t('amount')} inputMode="decimal" ltr value={amount} onChange={(e) => change(() => setAmount(cleanAmountInput(e.target.value)))} />
        <TextField label={t('reason')} value={reason} maxLength={200} onChange={(e) => change(() => setReason(e.target.value))} hint={t('reasonHint')} />
        {confirming && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm font-medium dark:bg-amber-950">{t('adjustConfirm', { amount: formatMoney(amount, locale), direction: t(direction) })}</p>}
        <InlineError error={make.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" variant={direction === 'debit' ? 'danger' : 'primary'} disabled={!valid || make.isPending}>{confirming ? t('confirmAdjust') : t('adjust')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Row({ r }: { r: Reseller }) {
  const t = useTranslations('Admin.resellers');
  const locale = useLocale();
  const qc = useQueryClient();
  const [adjusting, setAdjusting] = useState(false);
  const toggle = useMutation({ mutationFn: () => updateReseller(r.id, { isActive: !r.isActive }), onSuccess: () => void qc.invalidateQueries({ queryKey: ['resellers'] }) });
  return (
    <li>
      <Card className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">{r.name}</p>
          <Badge tone={r.isActive ? 'good' : 'bad'}>{r.isActive ? t('active') : t('inactive')}</Badge>
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm md:grid-cols-4">
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('balance')}</dt><dd className="font-semibold">{formatMoney(r.balance, locale)}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('available')}</dt><dd>{formatMoney(r.available, locale)}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('creditLimit')}</dt><dd>{formatMoney(r.creditLimit, locale)}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('discount')}</dt><dd dir="ltr" className="text-start">{r.discountPct}%</dd></div>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setAdjusting(true)}>{t('adjust')}</Button>
          <Button variant="secondary" onClick={() => toggle.mutate()} disabled={toggle.isPending}>{r.isActive ? t('deactivate') : t('activate')}</Button>
        </div>
        <InlineError error={toggle.error} />
      </Card>
      {adjusting && <AdjustForm r={r} onClose={() => setAdjusting(false)} />}
    </li>
  );
}

function Resellers() {
  const t = useTranslations('Admin.resellers');
  const { tenantId } = useScope();
  const [creating, setCreating] = useState(false);
  const q = useQuery({ queryKey: ['resellers', tenantId], queryFn: () => listResellers(tenantId) });
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={<Button onClick={() => setCreating(true)}>{t('create')}</Button>} />
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} hint={t('emptyHint')} action={<Button onClick={() => setCreating(true)}>{t('create')}</Button>} />}
      <ul className="flex flex-col gap-2">{q.data?.map((r) => <Row key={r.id} r={r} />)}</ul>
      {creating && <CreateForm onClose={() => setCreating(false)} />}
    </>
  );
}

export function ResellersScreen() {
  return (
    <NeedsTenant>
      <Resellers />
    </NeedsTenant>
  );
}
