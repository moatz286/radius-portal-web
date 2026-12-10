'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { currentShift, getWallet, listPlans, sell } from '@/lib/admin-api';
import type { Plan, Sale } from '@/lib/admin-types';
import { hasCode } from '@/lib/error-codes';
import { ApiError } from '@/lib/api-client';
import { cents, fromCents } from '@/lib/money';
import { describeData, describeDuration, formatMoney } from '@/lib/format';
import { cleanAmountInput, parseInteger, parseMoney } from '@/lib/input';
import { formatTime } from '@/lib/khartoum';
import { clearPending, loadPending, newKey, savePending } from '@/lib/pos-pending';
import { quote } from '@/lib/quote';
import { loadPrintPrefs } from '@/lib/printing/rawbt';
import { useScope } from '@/components/admin/auth';
import { NeedsTenant } from '@/components/admin/shell';
import { VoucherSheet, printVouchers } from '@/components/print/voucher-sheet';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Button, Card, TextField, cx } from '@/components/ui/ui';
import { SendCard } from '@/components/admin/send-card';
import { CopyButton } from '@/components/portal/copy-button';

function SaleResult({ sale, isReseller, onNew }: { sale: Sale; isReseller: boolean; onNew: () => void }) {
  const t = useTranslations('Pos.sell');
  const locale = useLocale();
  const info = { codes: sale.codes, layout: sale.layout, planCode: sale.plan?.code ?? '', planName: sale.plan?.name ?? '', price: sale.plan?.price ?? '0' };
  return (
    <section aria-labelledby="sold" className="flex flex-col gap-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 dark:border-emerald-700 dark:bg-emerald-950">
      <h2 id="sold" className="text-lg font-semibold">{t('sold')}</h2>
      {sale.replayed && <p className="text-sm">{t('replayed')}</p>}
      <ul className="flex flex-col gap-2">
        {sale.codes.map((c) => (
          <li key={c} className="flex items-center justify-between gap-3">
            <output dir="ltr" data-testid="voucher-code" className="select-all break-all font-mono text-3xl font-bold tracking-widest">{c}</output>
            <CopyButton value={c} label={c} />
          </li>
        ))}
      </ul>
      <dl className="grid grid-cols-2 gap-y-1 text-sm">
        <dt>{t('priceCharged')}</dt>
        <dd className="text-end font-semibold" data-testid="retail-total">{formatMoney(sale.retailTotal, locale)}</dd>
        {sale.tender && (
          <>
            <dt>{t('cashReceived')}</dt>
            <dd className="text-end" data-testid="cash-received">{formatMoney(sale.tender.received, locale)}</dd>
            <dt className="text-base font-semibold">{t('changeDue')}</dt>
            <dd className="text-end text-2xl font-bold" data-testid="change-due">{formatMoney(sale.tender.change, locale)}</dd>
          </>
        )}
        {isReseller && sale.balance !== null && (
          <>
            <dt>{t('walletCharged')}</dt>
            <dd className="text-end" data-testid="wallet-charged">{formatMoney(sale.total, locale)}</dd>
            <dt>{t('walletBalance')}</dt>
            <dd className="text-end">{formatMoney(sale.balance, locale)}</dd>
          </>
        )}
      </dl>
      {!sale.shiftId && <p className="text-sm text-amber-800 dark:text-amber-300">{t('noShiftNote')}</p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => printVouchers(info, loadPrintPrefs().mode)}>{t('print')}</Button>
        <SendCard codes={sale.codes} />
        <Button variant="secondary" onClick={onNew}>{t('newSale')}</Button>
      </div>
      <VoucherSheet info={info} />
    </section>
  );
}

function ShiftBanner() {
  const t = useTranslations('Pos.sell');
  const locale = useLocale();
  const q = useQuery({ queryKey: ['shift-current'], queryFn: currentShift, staleTime: 30_000 });
  if (q.isPending || q.error) return null;
  return q.data ? (
    <p className="text-sm text-zinc-600 dark:text-zinc-400" data-testid="shift-banner">
      {t('shiftOpen', { time: formatTime(q.data.openedAt, locale) })} · <Link href="/pos/shift" className="underline">{t('shiftManage')}</Link>
    </p>
  ) : (
    <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100" data-testid="shift-banner">
      {t('noShift')} <Link href="/pos/shift" className="font-semibold underline">{t('openShiftLink')}</Link>
    </p>
  );
}

function Sell() {
  const t = useTranslations('Pos.sell');
  const u = useTranslations('Admin.units');
  const locale = useLocale();
  const qc = useQueryClient();
  const { user, tenantId } = useScope();
  const isReseller = user.role === 'RESELLER';
  const hasShifts = user.role !== 'SUPER_ADMIN';
  const plans = useQuery({ queryKey: ['pos-plans', tenantId], queryFn: () => listPlans(tenantId) });
  const wallet = useQuery({ queryKey: ['wallet'], queryFn: getWallet, enabled: isReseller });
  // A sale that was sent before a reload and never answered comes back as it was, with its original key.
  const [pending] = useState(loadPending);
  const [planId, setPlanId] = useState(pending?.planId ?? '');
  const [qtyText, setQtyText] = useState(pending ? String(pending.quantity) : '1');
  const [cashText, setCashText] = useState(pending?.received ?? '');
  const [sale, setSale] = useState<Sale | null>(null);
  // One key per sale attempt, kept until the sale succeeds (and across a reload of the tab): if the answer is lost and the
  // cashier presses Sell again, the API returns the first sale instead of selling twice. Any change to the sale gets a new key.
  const key = useRef(pending?.key ?? newKey());
  const [resumed, setResumed] = useState(!!pending);

  const sellable = plans.data?.filter((p) => p.isActive) ?? [];
  const plan: Plan | undefined = sellable.find((p) => p.id === planId);
  const qty = parseInteger(qtyText);
  const qtyOk = qty >= 1 && qty <= 200;
  const discount = isReseller ? (wallet.data?.discountPct ?? '0') : '0';
  const q = plan && qtyOk ? quote(plan.price, qty, discount) : null;
  const received = parseMoney(cashText);
  const tenderTooLow = !!q && received !== null && cents(received) < cents(q.retail);
  const change = q && received !== null && !tenderTooLow ? fromCents(cents(received) - cents(q.retail)) : null;
  const cashBad = cashText.trim() !== '' && received === null;

  const changed = () => {
    key.current = newKey();
    setResumed(false);
    clearPending();
    submit.reset();
  };

  const submit = useMutation({
    mutationFn: () => {
      if (!plan || !qtyOk) throw new Error('not ready');
      savePending({ key: key.current, planId: plan.id, quantity: qty, received: cashText });
      return sell({ planId: plan.id, quantity: qty, layout: loadPrintPrefs().layout, ...(received !== null ? { tender: { method: 'CASH' as const, received } } : {}) }, key.current);
    },
    onSuccess: (s) => {
      clearPending();
      key.current = newKey();
      setResumed(false);
      setSale(s);
      void qc.invalidateQueries({ queryKey: ['wallet'] });
      void qc.invalidateQueries({ queryKey: ['transactions'] });
      void qc.invalidateQueries({ queryKey: ['shift-current'] });
    },
    onError: (e) => {
      // A refusal means nothing was sold, so the attempt is over and the next one is a new action. A lost connection or a
      // server fault might have gone through: the key is kept, and the next press settles it.
      const refused = e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429;
      if (refused || hasCode(e, 'IDEMPOTENCY_KEY_REUSED')) {
        clearPending();
        key.current = newKey();
        setResumed(false);
      }
    },
  });

  if (sale) {
    return (
      <>
        <PageHeader title={t('title')} />
        <SaleResult sale={sale} isReseller={isReseller} onNew={() => { setSale(null); setQtyText('1'); setCashText(''); submit.reset(); }} />
      </>
    );
  }

  return (
    <>
      <PageHeader title={t('title')} subtitle={isReseller && wallet.data ? t('available', { amount: formatMoney(wallet.data.available, locale) }) : !isReseller ? t('directSaleNote') : undefined} />
      {hasShifts && <ShiftBanner />}
      {resumed && !!plan && (
        <p role="status" data-testid="resumed" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">{t('resumed')}</p>
      )}
      {plans.isPending && <LoadingBlock rows={3} />}
      {plans.error && <ErrorState error={plans.error} onRetry={() => void plans.refetch()} />}
      {plans.data && sellable.length === 0 && <EmptyState title={t('noPlans')} hint={t('noPlansHint')} />}
      <div role="radiogroup" aria-label={t('choosePlan')} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {sellable.map((p) => {
          const d = describeDuration(p.validitySeconds);
          const data = p.dataMiB === null ? t('unlimited') : (() => { const x = describeData(p.dataMiB); return u(x.unit, { value: x.value }); })();
          return (
            <button key={p.id} type="button" role="radio" aria-checked={planId === p.id} onClick={() => { setPlanId(p.id); changed(); }} className={cx('flex min-h-20 flex-col items-start gap-1 rounded-2xl border-2 p-4 text-start', planId === p.id ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950' : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900')}>
              <span className="text-base font-semibold">{p.name}</span>
              <span className="text-sm text-zinc-600 dark:text-zinc-400">{u(d.unit, { count: d.count })} · {data}</span>
              <span className="text-lg font-bold">{formatMoney(p.price, locale)}</span>
            </button>
          );
        })}
      </div>
      {plan && (
        <Card className="flex flex-col gap-3">
          {/* The stepper reads like a number line (minus left, plus right) in both languages. */}
          <div dir="ltr" className="flex items-end gap-2">
            <Button variant="secondary" aria-label={t('less')} onClick={() => { setQtyText(String(Math.max(1, (qtyOk ? qty : 1) - 1))); changed(); }}>−</Button>
            {/* Only the buttons' order is fixed left to right; the field's label keeps the page's direction. */}
            <div dir={locale === 'ar' ? 'rtl' : 'ltr'} className="flex-1">
              <TextField label={t('quantity')} inputMode="numeric" ltr value={qtyText} onChange={(e) => { setQtyText(e.target.value); changed(); }} error={qtyText && !qtyOk ? t('quantityHint') : null} />
            </div>
            <Button variant="secondary" aria-label={t('more')} onClick={() => { setQtyText(String(Math.min(200, (qtyOk ? qty : 0) + 1))); changed(); }}>+</Button>
          </div>
          {q && (
            <dl className="grid grid-cols-2 gap-y-1 text-sm">
              <dt className="text-zinc-600 dark:text-zinc-400">{t('collect')}</dt>
              <dd className="text-end text-2xl font-bold" data-testid="collect">{formatMoney(q.retail, locale)}</dd>
              {isReseller && (
                <>
                  <dt className="text-zinc-600 dark:text-zinc-400">{t('walletCost')}</dt>
                  <dd className="text-end">{formatMoney(q.walletCost, locale)}</dd>
                </>
              )}
            </dl>
          )}
          <TextField
            label={t('cashReceivedOptional')}
            hint={t('cashHint')}
            inputMode="decimal"
            ltr
            value={cashText}
            onChange={(e) => { setCashText(cleanAmountInput(e.target.value)); changed(); }}
            error={cashBad ? t('cashInvalid') : tenderTooLow ? t('cashTooLow') : null}
          />
          {change !== null && (
            <p className="text-lg font-semibold" data-testid="change-preview" role="status">{t('changeDue')}: {formatMoney(change, locale)}</p>
          )}
          <div data-testid="sell-error"><InlineError error={submit.error} /></div>
          <Button onClick={() => submit.mutate()} disabled={!qtyOk || submit.isPending || tenderTooLow || cashBad || (isReseller && wallet.isPending)} className="min-h-14 text-base">
            {submit.isPending ? t('selling') : t('sell')}
          </Button>
        </Card>
      )}
    </>
  );
}

export function SellScreen() {
  return (
    <NeedsTenant>
      <Sell />
    </NeedsTenant>
  );
}
