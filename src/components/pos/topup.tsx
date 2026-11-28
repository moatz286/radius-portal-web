'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { startTopUp } from '@/lib/admin-api';
import { ApiError, getPaymentStatus } from '@/lib/api-client';
import type { TopUp } from '@/lib/admin-types';
import { formatMoney } from '@/lib/format';
import { cleanAmountInput, parseAmount } from '@/lib/input';
import type { PortalInfo } from '@/lib/portal-types';
import { OpenPayment } from '@/components/portal/pay-view';
import { InlineError } from '@/components/ui/states';
import { Button, Card, TextField } from '@/components/ui/ui';

/**
 * Adds money to the reseller's wallet: they pay the exact amount by Bankak, send the receipt, and wait for the provider to
 * approve it. The receipt upload and the status check need no sign-in (the payment id is the secret), so they go to the
 * API directly, as on the customer's payment page.
 */
export function TopUpCard({ onPaid }: { onPaid: () => void }) {
  const t = useTranslations('Pos.topup');
  const [topup, setTopup] = useState<TopUp | null>(null);
  const [open, setOpen] = useState(false);
  if (topup) return <TopUpPayment topup={topup} onPaid={onPaid} onDone={() => { setTopup(null); setOpen(false); }} />;
  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)} className="self-start">
        {t('start')}
      </Button>
    );
  }
  return <TopUpForm onStarted={setTopup} onCancel={() => setOpen(false)} />;
}

function TopUpForm({ onStarted, onCancel }: { onStarted: (t: TopUp) => void; onCancel: () => void }) {
  const t = useTranslations('Pos.topup');
  const tc = useTranslations('Admin');
  const [amountText, setAmountText] = useState('');
  const amount = parseAmount(amountText);
  const start = useMutation({ mutationFn: () => startTopUp(amount!), onSuccess: onStarted });
  // The provider has not set a receiving account yet.
  const noAccount = start.error instanceof ApiError && start.error.status === 409 && !start.error.code;
  return (
    <Card>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (amount) start.mutate(); }}>
        <h2 className="text-lg font-semibold">{t('title')}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('help')}</p>
        <TextField label={t('amount')} hint="SDG" inputMode="decimal" ltr value={amountText} onChange={(e) => setAmountText(cleanAmountInput(e.target.value))} error={amountText && !amount ? t('amountInvalid') : null} />
        {noAccount ? <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{t('noAccount')}</p> : <InlineError error={start.error} />}
        <div className="flex gap-2">
          <Button type="submit" disabled={!amount || start.isPending}>{start.isPending ? t('starting') : t('continue')}</Button>
          <Button variant="secondary" onClick={onCancel}>{tc('actions.cancel')}</Button>
        </div>
      </form>
    </Card>
  );
}

function TopUpPayment({ topup, onPaid, onDone }: { topup: TopUp; onPaid: () => void; onDone: () => void }) {
  const t = useTranslations('Pos.topup');
  const locale = useLocale();
  const qc = useQueryClient();
  const status = useQuery({
    queryKey: ['topup', topup.id],
    queryFn: () => getPaymentStatus(topup.id),
    // While the provider checks the receipt, ask again every 5 seconds.
    refetchInterval: (q) => (q.state.data?.status === 'AWAITING_REVIEW' ? 5000 : false),
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  });
  const state = status.data?.status ?? 'OPEN';
  useEffect(() => {
    if (state === 'PAID') onPaid();
  }, [state, onPaid]);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['topup', topup.id] });
  // The same payment view the customer sees, with this top-up's details.
  const info: PortalInfo = { name: '', currency: 'SDG', acceptingPayments: true, payTo: topup.payTo, plans: [] };

  if (state === 'PAID') {
    return (
      <Card className="flex flex-col gap-3 border-emerald-300 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950" role="status">
        <h2 className="text-lg font-semibold">{t('paidTitle')}</h2>
        <p>{t('paidBody', { amount: formatMoney(topup.amount, locale) })}</p>
        <Button onClick={onDone} className="self-start">{t('done')}</Button>
      </Card>
    );
  }
  if (state === 'AWAITING_REVIEW') {
    return (
      <Card className="flex flex-col gap-2" role="status" aria-live="polite">
        <h2 className="text-lg font-semibold">{t('waitingTitle')}</h2>
        <p>{t('waitingBody')}</p>
      </Card>
    );
  }
  if (state === 'EXPIRED' || state === 'CANCELLED') {
    return (
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t('expiredTitle')}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('expiredBody')}</p>
        <Button onClick={onDone} className="self-start">{t('startAgain')}</Button>
      </Card>
    );
  }
  return (
    <OpenPayment
      payment={{ id: topup.id, code: topup.code, amount: topup.amount, status: 'OPEN', expiresAt: topup.expiresAt, rejectReason: status.data?.rejectReason }}
      info={info}
      onSent={refresh}
      onExpired={refresh}
    />
  );
}
