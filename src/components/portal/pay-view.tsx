'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { Link } from '@/i18n/navigation';
import { ApiError, getPaymentStatus, getPortalInfo } from '@/lib/api-client';
import { formatAmount, groupAccount, isolateLtr } from '@/lib/format';
import { hotspotQuery } from '@/lib/hotspot';
import type { PaymentStatus, PortalInfo } from '@/lib/portal-types';
import { queryKeys } from '@/lib/query-keys';
import { errorKey } from './errors';
import { Countdown } from './countdown';
import { CopyButton } from './copy-button';
import { ReceiptForm } from './receipt-form';
import { useHotspot } from './use-hotspot';
import { VoucherCard } from './voucher-card';

export function PayView({ tenant, id }: { tenant: string; id: string }) {
  const t = useTranslations('Portal');
  const queryClient = useQueryClient();
  const hotspot = useHotspot();

  const payment = useQuery({
    queryKey: queryKeys.payment(id),
    queryFn: () => getPaymentStatus(id),
    // While a person checks the receipt the page asks again; at every other stage it waits.
    refetchInterval: (q) => (q.state.data?.status === 'AWAITING_REVIEW' ? 5000 : false),
    retry: (count, e) => !(e instanceof ApiError && e.status === 404) && count < 2,
  });
  const info = useQuery({ queryKey: queryKeys.portal(tenant), queryFn: () => getPortalInfo(tenant), staleTime: 5 * 60_000 });

  const refresh = useCallback(() => void queryClient.invalidateQueries({ queryKey: queryKeys.payment(id) }), [queryClient, id]);
  const plansLink = (
    <Link href={`/portal/${tenant}${hotspotQuery(hotspot)}`} className="inline-block rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white hover:bg-emerald-700">
      {t('pay.startAgain')}
    </Link>
  );

  if (payment.isPending) return <p role="status" aria-busy="true" className="py-10 text-center text-zinc-600 dark:text-zinc-400">{t('pay.loading')}</p>;

  if (payment.isError) {
    if (payment.error instanceof ApiError && payment.error.status === 404) {
      return (
        <section className="flex flex-col items-start gap-3 py-6">
          <h1 className="text-xl font-semibold">{t('pay.notFoundTitle')}</h1>
          <p className="text-zinc-600 dark:text-zinc-400">{t('pay.notFoundBody')}</p>
          {plansLink}
        </section>
      );
    }
    return (
      <section role="alert" className="flex flex-col items-start gap-3 py-6">
        <p>{t(errorKey(payment.error, 'load'))}</p>
        <button type="button" onClick={() => payment.refetch()} className="rounded-xl border border-zinc-300 px-4 py-2.5 font-medium dark:border-zinc-700">
          {t('errors.retry')}
        </button>
      </section>
    );
  }

  const p = payment.data;
  switch (p.status) {
    case 'PAID':
      return p.voucher ? (
        <VoucherCard code={p.voucher.code} loginUrl={hotspot.loginUrl} />
      ) : (
        <p role="status" className="rounded-xl bg-emerald-50 p-4 dark:bg-emerald-950">{t('pay.paidNoVoucher')}</p>
      );
    case 'AWAITING_REVIEW':
      return (
        <section role="status" aria-live="polite" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 shadow-soft p-5 dark:border-zinc-800">
          <h1 className="text-xl font-semibold">{t('pay.waitingTitle')}</h1>
          <p>{t('pay.waitingBody')}</p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('pay.waitingNote')}</p>
        </section>
      );
    case 'EXPIRED':
    case 'CANCELLED':
      return (
        <section className="flex flex-col items-start gap-3 py-6">
          <h1 className="text-xl font-semibold">{t('pay.expiredTitle')}</h1>
          <p className="text-zinc-600 dark:text-zinc-400">{t('pay.expiredBody')}</p>
          {plansLink}
        </section>
      );
    default:
      return <OpenPayment payment={p} info={info.data} onSent={refresh} onExpired={refresh} />;
  }
}

export function OpenPayment({ payment, info, onSent, onExpired }: { payment: PaymentStatus; info: PortalInfo | undefined; onSent: () => void; onExpired: () => void }) {
  const t = useTranslations('Portal');
  const locale = useLocale();
  const currency = info?.currency ?? 'SDG';
  const amount = `${formatAmount(payment.amount, locale)} ${currency}`;
  const account = info?.payTo ? groupAccount(info.payTo.account) : null;

  const row = (label: string, value: string, copy = false) => (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div>
        <dt className="text-sm text-zinc-600 dark:text-zinc-400">{label}</dt>
        <dd className="font-medium" dir="auto">{value}</dd>
      </div>
      {copy && <CopyButton value={value.replaceAll(' ', '')} label={label} />}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">{t('pay.title')}</h1>

      {payment.rejectReason && (
        <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          {t('pay.rejected', { reason: payment.rejectReason })}
        </p>
      )}

      <section aria-labelledby="step1" className="rounded-2xl border border-zinc-200 shadow-soft p-5 dark:border-zinc-800">
        <h2 id="step1" className="text-lg font-semibold" dir="auto">{t('pay.step1', { amount: isolateLtr(amount) })}</h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{t('pay.exactAmount')}</p>
        <dl className="mt-3 divide-y divide-zinc-200 dark:divide-zinc-800">
          {account && row(t('pay.toAccount'), account, true)}
          {info?.payTo?.title && row(t('pay.accountTitle'), info.payTo.title)}
          {row(t('pay.reference'), payment.code, true)}
        </dl>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{t('pay.referenceHelp')}</p>
        <p className="mt-3 text-sm">
          {t('pay.timeLeft')}: <Countdown until={payment.expiresAt} onDone={onExpired} />
        </p>
      </section>

      <section aria-labelledby="step2" className="rounded-2xl border border-zinc-200 shadow-soft p-5 dark:border-zinc-800">
        <h2 id="step2" className="mb-4 text-lg font-semibold">{t('pay.step2')}</h2>
        <ReceiptForm paymentId={payment.id} onSent={onSent} />
      </section>
    </div>
  );
}
