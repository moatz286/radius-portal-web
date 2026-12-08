'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import {
  approveProviderPayment, fetchProviderPaymentImage, getBillingAccount, getOwnAccount, listProviderPayments, rejectProviderPayment, setOwnAccount, submitProviderPayment,
} from '@/lib/admin-api';
import type { ProviderInvoice, ProviderPayment, ProviderPaymentStatus } from '@/lib/admin-types';
import { formatMoney } from '@/lib/format';
import { formatDateTime } from '@/lib/khartoum';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock } from '@/components/ui/states';
import { Badge, Button, Card, TextField, cx } from '@/components/ui/ui';
import { useScope } from './auth';
import { useUnseenDecisions } from './nav-badges';

const TONE = { PENDING: 'warn', APPROVED: 'good', REJECTED: 'bad' } as const;
const MAX_BYTES = 5 * 1024 * 1024;

function CopyButton({ value }: { value: string }) {
  const t = useTranslations('Admin.providerPayments');
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="secondary"
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        });
      }}
    >
      {done ? t('copied') : t('copy')}
    </Button>
  );
}

/** The account a provider pays its package into, with a copy button for each detail. */
export function PayIntoCard() {
  const t = useTranslations('Admin.providerPayments');
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['billing-account', tenantId], queryFn: () => getBillingAccount(tenantId), staleTime: 60_000 });
  if (q.isPending) return <LoadingBlock rows={1} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <EmptyState title={t('noAccount')} />;
  const rows: [string, string][] = [[t('bank'), q.data.bankName], [t('name'), q.data.accountName], [t('number'), q.data.accountNumber]];
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold">{t('accountTitle')}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('accountHelp')}</p>
      </div>
      <dl className="flex flex-col gap-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 border-b border-zinc-200 pb-2 last:border-0 dark:border-zinc-800">
            <div>
              <dt className="text-sm text-zinc-600 dark:text-zinc-400">{label}</dt>
              <dd className="text-lg font-semibold"><bdi>{value}</bdi></dd>
            </div>
            <CopyButton value={value} />
          </div>
        ))}
      </dl>
      {q.data.note && <p className="text-sm font-medium">{q.data.note}</p>}
    </Card>
  );
}

/** The provider says it paid an invoice: the transfer reference, the amount and a picture of the receipt. */
export function SendReceiptModal({ inv, onClose }: { inv: ProviderInvoice; onClose: () => void }) {
  const t = useTranslations('Admin.providerPayments');
  const tc = useTranslations('Admin');
  const locale = useLocale();
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [reference, setReference] = useState('');
  const [amount, setAmount] = useState(inv.amount.replace(/\.00$/, ''));
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const tooBig = !!file && file.size > MAX_BYTES;
  const valid = reference.trim() && /^\d{1,12}(\.\d{1,2})?$/.test(amount.trim()) && file && !tooBig;
  const send = useMutation({
    mutationFn: () => submitProviderPayment({ invoiceId: inv.id, reference: reference.trim(), amount: amount.trim(), ...(note.trim() ? { note: note.trim() } : {}), ...(tenantId ? { tenantId } : {}) }, file!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['provider-payments'] });
      onClose();
    },
  });
  return (
    <Modal title={t('sendTitle')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) send.mutate(); }}>
        <p className="font-medium">{t('invoiceLine', { amount: formatMoney(inv.amount, locale), tier: inv.tier })}</p>
        <TextField label={t('reference')} ltr maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} />
        <TextField label={t('amount')} ltr inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <TextField label={t('note')} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        <TextField label={t('picture')} hint={tooBig ? t('tooBig') : t('pictureHint')} error={tooBig ? t('tooBig') : null} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <InlineError error={send.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!valid || send.isPending}>{send.isPending ? t('sending') : t('submit')}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** A provider's receipts and whether each was accepted. */
export function MyPayments() {
  const t = useTranslations('Admin.providerPayments');
  const locale = useLocale();
  const { tenantId, user } = useScope();
  const unseen = useUnseenDecisions(user);
  const q = useQuery({ queryKey: ['provider-payments', 'mine', tenantId], queryFn: () => listProviderPayments(undefined, tenantId), refetchInterval: 30_000 });
  return (
    <section aria-labelledby="mypay" className="flex flex-col gap-3">
      <h2 id="mypay" className="text-lg font-semibold">{t('mineTitle')}</h2>
      {unseen.items.length > 0 && (
        <div role="status" className="flex flex-col gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-medium dark:bg-emerald-950">
          {unseen.items.map((p) => <p key={p.id}>{p.status === 'REJECTED' ? t('decisionRefused', { reference: p.reference, reason: p.rejectReason ?? '—' }) : t('decisionAccepted', { reference: p.reference })}</p>)}
          <Button variant="secondary" onClick={unseen.acknowledge} className="self-start">{t('gotIt')}</Button>
        </div>
      )}
      {q.isPending && <LoadingBlock rows={1} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('none')} />}
      <ul className="flex flex-col gap-3">
        {q.data?.map((p) => (
          <li key={p.id}>
            <Card className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{formatMoney(p.amount, locale)} · <bdi dir="ltr" className="font-mono text-sm font-normal">{p.reference}</bdi></p>
                <Badge tone={TONE[p.status]}>{t(`status.${p.status}`)}</Badge>
              </div>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('sent', { at: formatDateTime(p.createdAt, locale) })}{p.decidedAt ? ` · ${t('decided', { at: formatDateTime(p.decidedAt, locale) })}` : ''}</p>
              {p.status === 'REJECTED' && p.rejectReason && <p role="status" className="text-sm font-medium text-red-700 dark:text-red-400">{t('reason', { reason: p.rejectReason })}</p>}
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Where the platform owner says providers should pay them. */
export function OwnerAccountCard() {
  const t = useTranslations('Admin.providerPayments.owner');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['own-account'], queryFn: getOwnAccount });
  const [f, setF] = useState<{ bankName: string; accountName: string; accountNumber: string; note: string } | null>(null);
  const v = f ?? { bankName: q.data?.bankName ?? '', accountName: q.data?.accountName ?? '', accountNumber: q.data?.accountNumber ?? '', note: q.data?.note ?? '' };
  const valid = v.bankName.trim() && v.accountName.trim() && v.accountNumber.trim();
  const save = useMutation({
    mutationFn: () => setOwnAccount({ bankName: v.bankName.trim(), accountName: v.accountName.trim(), accountNumber: v.accountNumber.trim(), ...(v.note.trim() ? { note: v.note.trim() } : {}) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['own-account'] }),
  });
  if (q.isPending) return <LoadingBlock rows={1} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setF({ ...v, [k]: e.target.value });
  return (
    <Card>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
        <div>
          <h2 className="text-lg font-semibold">{t('title')}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('help')}</p>
        </div>
        <TextField label={t('bank')} maxLength={80} value={v.bankName} onChange={set('bankName')} />
        <TextField label={t('name')} maxLength={120} value={v.accountName} onChange={set('accountName')} />
        <TextField label={t('number')} ltr maxLength={60} value={v.accountNumber} onChange={set('accountNumber')} />
        <TextField label={t('note')} maxLength={300} value={v.note} onChange={set('note')} />
        <InlineError error={save.error} />
        {save.isSuccess && !save.isPending && <p role="status" className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{t('saved')}</p>}
        <div><Button type="submit" disabled={!valid || save.isPending}>{t('save')}</Button></div>
      </form>
    </Card>
  );
}

function ReceiptPicture({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useTranslations('Admin');
  const img = useQuery({ queryKey: ['provider-payment-image', id], queryFn: () => fetchProviderPaymentImage(id), staleTime: Infinity, gcTime: 0 });
  useEffect(() => () => { if (img.data) URL.revokeObjectURL(img.data); }, [img.data]);
  return (
    <Modal title={t('payments.image')} onClose={onClose} closeLabel={t('actions.close')}>
      {img.isPending && <LoadingBlock rows={1} />}
      {img.error && <ErrorState error={img.error} onRetry={() => void img.refetch()} />}
      {/* eslint-disable-next-line @next/next/no-img-element -- a blob URL of a private image: nothing to optimise or cache */}
      {img.data && <img src={img.data} alt={t('payments.imageAlt')} className="max-h-[70vh] w-full rounded-xl object-contain" />}
    </Modal>
  );
}

function Decision({ p, mode, onClose }: { p: ProviderPayment; mode: 'accept' | 'refuse'; onClose: () => void }) {
  const t = useTranslations('Admin.providerPayments.queue');
  const tc = useTranslations('Admin');
  const locale = useLocale();
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const run = useMutation({
    mutationFn: () => (mode === 'accept' ? approveProviderPayment(p.id) : rejectProviderPayment(p.id, reason.trim())),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['provider-payments'] });
      void qc.invalidateQueries({ queryKey: ['platform'] });
      onClose();
    },
  });
  return (
    <Modal title={mode === 'accept' ? t('acceptTitle') : t('refuseTitle')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (mode === 'accept' || reason.trim()) run.mutate(); }}>
        {mode === 'accept' ? <p>{t('acceptBody', { provider: p.tenant?.name ?? '', amount: formatMoney(p.invoice?.amount ?? p.amount, locale) })}</p> : <TextField label={t('reasonLabel')} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}
        <InlineError error={run.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" variant={mode === 'accept' ? 'primary' : 'danger'} disabled={run.isPending || (mode === 'refuse' && !reason.trim())}>{mode === 'accept' ? t('accept') : t('refuse')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function PaymentCard({ p }: { p: ProviderPayment }) {
  const t = useTranslations('Admin.providerPayments');
  const locale = useLocale();
  const [mode, setMode] = useState<'accept' | 'refuse' | null>(null);
  const [view, setView] = useState(false);
  const differs = !!p.invoice && Number(p.invoice.amount) !== Number(p.amount);
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{p.tenant?.name} <bdi dir="ltr" className="font-mono text-sm font-normal text-zinc-600 dark:text-zinc-400">{p.tenant?.slug}</bdi></p>
          <p className="text-lg font-semibold">{formatMoney(p.amount, locale)}</p>
        </div>
        <Badge tone={TONE[p.status]}>{t(`status.${p.status}`)}</Badge>
      </div>
      {p.invoice && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('queue.for', { from: formatDateTime(p.invoice.periodStart, locale), to: formatDateTime(p.invoice.periodEnd, locale) })} · {p.invoice.tier} · {formatMoney(p.invoice.amount, locale)}</p>}
      {differs && p.invoice && <Badge tone="warn">{t('queue.amountDiffers', { invoice: formatMoney(p.invoice.amount, locale) })}</Badge>}
      <p className="text-sm">{t('reference')}: <bdi dir="ltr" className="font-mono">{p.reference}</bdi></p>
      {p.note && <p className="text-sm">{p.note}</p>}
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('sent', { at: formatDateTime(p.createdAt, locale) })}</p>
      {p.status === 'REJECTED' && p.rejectReason && <p className="text-sm font-medium text-red-700 dark:text-red-400">{t('reason', { reason: p.rejectReason })}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setView(true)}>{t('queue.viewReceipt')}</Button>
        {p.status === 'PENDING' && (
          <>
            <Button onClick={() => setMode('accept')}>{t('queue.accept')}</Button>
            <Button variant="danger" onClick={() => setMode('refuse')}>{t('queue.refuse')}</Button>
          </>
        )}
      </div>
      {view && <ReceiptPicture id={p.id} onClose={() => setView(false)} />}
      {mode && <Decision p={p} mode={mode} onClose={() => setMode(null)} />}
    </Card>
  );
}

const TABS: (ProviderPaymentStatus | 'ALL')[] = ['PENDING', 'APPROVED', 'REJECTED', 'ALL'];

/** The platform owner's queue of what providers say they paid. */
export function ProviderPaymentsQueue() {
  const t = useTranslations('Admin.providerPayments.queue');
  const [tab, setTab] = useState<ProviderPaymentStatus | 'ALL'>('PENDING');
  const q = useQuery({ queryKey: ['provider-payments', 'queue', tab], queryFn: () => listProviderPayments(tab === 'ALL' ? undefined : tab), refetchInterval: tab === 'PENDING' ? 30_000 : false });
  return (
    <>
      <div role="tablist" aria-label={t('tabs.providers')} className="flex gap-1 overflow-x-auto rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
        {TABS.map((d) => (
          <button key={d} role="tab" type="button" aria-selected={tab === d} onClick={() => setTab(d)} className={cx('min-h-10 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-medium', tab === d ? 'bg-white shadow dark:bg-zinc-950' : 'text-zinc-600 dark:text-zinc-400')}>
            {t(`tab.${d}`)}
          </button>
        ))}
      </div>
      {q.isPending && <LoadingBlock rows={2} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} />}
      <div className="flex flex-col gap-3">{q.data?.map((p) => <PaymentCard key={p.id} p={p} />)}</div>
    </>
  );
}
