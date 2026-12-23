'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { getBilling, listProviderInvoices, payProviderInvoice, setTenantBilling, voidProviderInvoice, listAllTiers } from '@/lib/admin-api';
import type { BillingView, ProviderInvoice, ProviderInvoiceStatus, Tenant } from '@/lib/admin-types';
import { formatMoney } from '@/lib/format';
import { formatDateTime } from '@/lib/khartoum';
import { tierName } from '@/lib/platform-tiers';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { MyPayments, PayIntoCard, SendReceiptModal } from './provider-payments';

const TONE = { OPEN: 'warn', PAID: 'good', VOID: 'neutral' } as const;
const STATUSES: ProviderInvoiceStatus[] = ['OPEN', 'PAID', 'VOID'];

/** True when an open invoice's due date has passed. */
export const isOverdue = (i: Pick<ProviderInvoice, 'status' | 'dueAt'>) => i.status === 'OPEN' && new Date(i.dueAt).getTime() < Date.now();

function InvoiceLine({ i, children }: { i: ProviderInvoice; children?: React.ReactNode }) {
  const t = useTranslations('Admin.billing');
  const locale = useLocale();
  const late = isOverdue(i);
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <div>
        {i.tenant && <p className="font-semibold">{i.tenant.name} <bdi dir="ltr" className="font-mono text-sm font-normal text-zinc-600 dark:text-zinc-400">{i.tenant.slug}</bdi></p>}
        <p className="font-semibold">{formatMoney(i.amount, locale)} · {i.tier}</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {t('period', { from: formatDateTime(i.periodStart, locale), to: formatDateTime(i.periodEnd, locale) })}
        </p>
        <p className={`text-sm ${late ? 'font-medium text-red-700 dark:text-red-400' : 'text-zinc-600 dark:text-zinc-400'}`}>
          {i.status === 'PAID' ? t('paidOn', { at: formatDateTime(i.paidAt, locale) }) : t('due', { at: formatDateTime(i.dueAt, locale) })}
          {i.reference ? ` · ${i.reference}` : ''}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {late && <Badge tone="bad">{t('overdue')}</Badge>}
        <Badge tone={TONE[i.status]}>{t(`status.${i.status}`)}</Badge>
        {children}
      </div>
    </Card>
  );
}

/** The button on a provider's own open invoice: "I paid", then the receipt. */
function SendReceipt({ inv }: { inv: ProviderInvoice }) {
  const t = useTranslations('Admin.providerPayments');
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{t('send')}</Button>
      {open && <SendReceiptModal inv={inv} onClose={() => setOpen(false)} />}
    </>
  );
}

/** A provider's own package, what it owes and its invoices. */
export function BillingScreen() {
  const t = useTranslations('Admin.billing');
  const locale = useLocale();
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['billing', tenantId], queryFn: () => getBilling(tenantId) });
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && !q.data.billing && <EmptyState title={t('none')} hint={t('noneHint')} />}
      {q.data?.billing && (
        <>
          <Card className="flex flex-col gap-1">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('package')}</p>
            <p className="text-xl font-semibold">{q.data.billing.tier} · {formatMoney(q.data.billing.price, locale)} <span className="text-sm font-normal">{t('perMonth')}</span></p>
            {Number(q.data.owing) > 0 ? (
              <p className="font-medium text-amber-700 dark:text-amber-400">{t('owing', { amount: formatMoney(q.data.owing, locale) })} · {t('due', { at: formatDateTime(q.data.nextDueAt, locale) })}</p>
            ) : (
              <p className="text-emerald-700 dark:text-emerald-400">{t('upToDate')}</p>
            )}
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('howToPay', { days: q.data.billing.graceDays })}</p>
          </Card>
          <PayIntoCard />
          <h2 className="text-lg font-semibold">{t('invoices')}</h2>
          <ul className="flex flex-col gap-3">
            {q.data.invoices.map((i) => <li key={i.id}><InvoiceLine i={i}>{i.status === 'OPEN' && <SendReceipt inv={i} />}</InvoiceLine></li>)}
          </ul>
          <MyPayments />
        </>
      )}
    </>
  );
}

function PayModal({ inv, onClose }: { inv: ProviderInvoice; onClose: () => void }) {
  const t = useTranslations('Admin.billing');
  const tc = useTranslations('Admin');
  const locale = useLocale();
  const qc = useQueryClient();
  const [method, setMethod] = useState('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const pay = useMutation({
    mutationFn: () => payProviderInvoice(inv.id, { method, ...(reference.trim() ? { reference: reference.trim() } : {}) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['provider-invoices'] });
      void qc.invalidateQueries({ queryKey: ['tenants'] });
      onClose();
    },
  });
  return (
    <Modal title={t('recordPayment')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); pay.mutate(); }}>
        <p>{inv.tenant?.name} · {formatMoney(inv.amount, locale)}</p>
        <SelectField label={t('method')} value={method} onChange={(e) => setMethod(e.target.value)}>
          {['BANK_TRANSFER', 'BANKAK', 'CASH', 'OTHER'].map((m) => <option key={m} value={m}>{t(`methods.${m}`)}</option>)}
        </SelectField>
        <TextField label={t('reference')} ltr maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
        <InlineError error={pay.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={pay.isPending}>{t('recordPayment')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function OpenInvoiceActions({ inv }: { inv: ProviderInvoice }) {
  const t = useTranslations('Admin.billing');
  const qc = useQueryClient();
  const [paying, setPaying] = useState(false);
  const cancel = useMutation({ mutationFn: () => voidProviderInvoice(inv.id), onSuccess: () => void qc.invalidateQueries({ queryKey: ['provider-invoices'] }) });
  return (
    <>
      <Button onClick={() => setPaying(true)}>{t('recordPayment')}</Button>
      <Button variant="secondary" disabled={cancel.isPending} onClick={() => cancel.mutate()}>{t('void')}</Button>
      {paying && <PayModal inv={inv} onClose={() => setPaying(false)} />}
    </>
  );
}

/** The platform operator's list of every provider's invoices. */
export function ProviderInvoicesScreen() {
  const t = useTranslations('Admin.billing');
  const [status, setStatus] = useState<'' | ProviderInvoiceStatus>('OPEN');
  const q = useQuery({ queryKey: ['provider-invoices', status], queryFn: () => listProviderInvoices(status || undefined) });
  return (
    <>
      <PageHeader title={t('invoicesTitle')} subtitle={t('invoicesSubtitle')} />
      <Card>
        <SelectField label={t('filter')} value={status} onChange={(e) => setStatus(e.target.value as '' | ProviderInvoiceStatus)}>
          <option value="">{t('all')}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
        </SelectField>
      </Card>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} />}
      <ul className="flex flex-col gap-3">
        {q.data?.map((i) => <li key={i.id}><InvoiceLine i={i}>{i.status === 'OPEN' && <OpenInvoiceActions inv={i} />}</InvoiceLine></li>)}
      </ul>
    </>
  );
}

/** Puts a provider on a package: its price, its limits, and its billing. */
export function BillingModal({ tn, onClose }: { tn: Tenant; onClose: () => void }) {
  const t = useTranslations('Admin.billing');
  const tc = useTranslations('Admin');
  const locale = useLocale();
  const qc = useQueryClient();
  const cur = useQuery({ queryKey: ['billing', tn.id], queryFn: () => getBilling(tn.id) });
  const [tier, setTier] = useState<string | null>(null);
  const [price, setPrice] = useState<string | null>(null);
  const tiers = useQuery({ queryKey: ['platform-tiers'], queryFn: listAllTiers });
  // The ones on offer, and the one this provider is on even if it is no longer offered.
  const packages = (tiers.data ?? []).filter((x) => x.isActive || x.code === cur.data?.billing?.tier);
  const chosen = tier ?? cur.data?.billing?.tier ?? packages[0]?.code ?? '';
  const priceText = price ?? (cur.data?.billing && tier === null ? cur.data.billing.price : String(packages.find((x) => x.code === chosen)?.price ?? ''));
  const priceNum = /^\d{1,10}(\.\d{1,2})?$/.test(priceText.trim()) ? Number(priceText) : NaN;
  const save = useMutation({
    mutationFn: () => setTenantBilling(tn.id, { tier: chosen, price: priceNum }),
    onSuccess: (data: BillingView) => {
      qc.setQueryData(['billing', tn.id], data);
      void qc.invalidateQueries({ queryKey: ['limits'] });
      onClose();
    },
  });
  return (
    <Modal title={t('modalTitle', { name: tn.name })} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (!Number.isNaN(priceNum)) save.mutate(); }}>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('modalHelp')}</p>
        {cur.isPending && <LoadingBlock rows={1} />}
        {cur.error && <ErrorState error={cur.error} onRetry={() => void cur.refetch()} />}
        {cur.data && (
          <>
            <SelectField label={t('package')} value={chosen} onChange={(e) => { setTier(e.target.value); setPrice(null); }}>
              {packages.map((x) => <option key={x.code} value={x.code}>{tierName(x, locale)} — {formatMoney(x.price, locale)}</option>)}
            </SelectField>
            <TextField label={t('price')} hint={t('priceHint')} inputMode="decimal" ltr value={priceText} onChange={(e) => setPrice(e.target.value)} error={Number.isNaN(priceNum) ? t('priceInvalid') : null} />
          </>
        )}
        <InlineError error={save.error ?? tiers.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!cur.data || Number.isNaN(priceNum) || save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}
