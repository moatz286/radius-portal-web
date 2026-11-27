'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { getWallet, listPlans, sell } from '@/lib/admin-api';
import type { Plan, Sale } from '@/lib/admin-types';
import { ApiError } from '@/lib/api-client';
import { describeData, describeDuration, formatMoney } from '@/lib/format';
import { parseInteger } from '@/lib/input';
import { quote } from '@/lib/shift';
import { loadPrintPrefs } from '@/lib/printing/rawbt';
import { VoucherSheet, printVouchers } from '@/components/print/voucher-sheet';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Button, Card, TextField, cx } from '@/components/ui/ui';
import { CopyButton } from '@/components/portal/copy-button';

function SaleResult({ sale, onNew }: { sale: Sale; onNew: () => void }) {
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
      <p className="text-sm">{t('charged', { total: formatMoney(sale.total, locale), balance: sale.balance ? formatMoney(sale.balance, locale) : '—' })}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => printVouchers(info, loadPrintPrefs().mode)}>{t('print')}</Button>
        <Button variant="secondary" onClick={onNew}>{t('newSale')}</Button>
      </div>
      <VoucherSheet info={info} />
    </section>
  );
}

export function SellScreen() {
  const t = useTranslations('Pos.sell');
  const u = useTranslations('Admin.units');
  const locale = useLocale();
  const qc = useQueryClient();
  const plans = useQuery({ queryKey: ['pos-plans'], queryFn: () => listPlans() });
  const wallet = useQuery({ queryKey: ['wallet'], queryFn: getWallet });
  const [planId, setPlanId] = useState('');
  const [qtyText, setQtyText] = useState('1');
  const [sale, setSale] = useState<Sale | null>(null);
  // One key per sale attempt: if the answer is lost and the cashier presses again, the API returns the first sale instead of charging twice.
  const key = useRef(crypto.randomUUID());
  const plan: Plan | undefined = plans.data?.find((p) => p.id === planId);
  const qty = parseInteger(qtyText);
  const qtyOk = qty >= 1 && qty <= 200;
  const q = plan && qtyOk ? quote(plan.price, qty, wallet.data?.discountPct ?? '0') : null;

  const submit = useMutation({
    mutationFn: () => sell({ planId, quantity: qty, layout: loadPrintPrefs().layout }, key.current),
    onSuccess: (s) => {
      setSale(s);
      key.current = crypto.randomUUID();
      void qc.invalidateQueries({ queryKey: ['wallet'] });
      void qc.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
  const pick = (id: string) => { setPlanId(id); key.current = crypto.randomUUID(); submit.reset(); };
  const setQty = (v: string) => { setQtyText(v); key.current = crypto.randomUUID(); submit.reset(); };

  if (sale) return <><PageHeader title={t('title')} /><SaleResult sale={sale} onNew={() => { setSale(null); setQtyText('1'); }} /></>;

  const short = submit.error instanceof ApiError && submit.error.status === 402;
  return (
    <>
      <PageHeader title={t('title')} subtitle={wallet.data ? t('available', { amount: formatMoney(wallet.data.available, locale) }) : undefined} />
      {plans.isPending && <LoadingBlock rows={3} />}
      {plans.error && <ErrorState error={plans.error} onRetry={() => void plans.refetch()} />}
      {plans.data?.length === 0 && <EmptyState title={t('noPlans')} hint={t('noPlansHint')} />}
      <div role="radiogroup" aria-label={t('choosePlan')} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {plans.data?.map((p) => {
          const d = describeDuration(p.validitySeconds);
          const data = p.dataMiB === null ? t('unlimited') : (() => { const x = describeData(p.dataMiB); return u(x.unit, { value: x.value }); })();
          return (
            <button key={p.id} type="button" role="radio" aria-checked={planId === p.id} onClick={() => pick(p.id)} className={cx('flex min-h-20 flex-col items-start gap-1 rounded-2xl border-2 p-4 text-start', planId === p.id ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950' : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900')}>
              <span className="text-base font-semibold">{p.name}</span>
              <span className="text-sm text-zinc-600 dark:text-zinc-400">{u(d.unit, { count: d.count })} · {data}</span>
              <span className="text-lg font-bold">{formatMoney(p.price, locale)}</span>
            </button>
          );
        })}
      </div>
      {plan && (
        <Card className="flex flex-col gap-3">
          <div className="flex items-end gap-2">
            <Button variant="secondary" aria-label={t('less')} onClick={() => setQty(String(Math.max(1, (qtyOk ? qty : 1) - 1)))}>−</Button>
            <TextField label={t('quantity')} inputMode="numeric" ltr value={qtyText} onChange={(e) => setQty(e.target.value)} error={qtyText && !qtyOk ? t('quantityHint') : null} fieldClassName="flex-1" />
            <Button variant="secondary" aria-label={t('more')} onClick={() => setQty(String(Math.min(200, (qtyOk ? qty : 0) + 1)))}>+</Button>
          </div>
          {q && (
            <dl className="grid grid-cols-2 gap-y-1 text-sm">
              <dt className="text-zinc-600 dark:text-zinc-400">{t('collect')}</dt>
              <dd className="text-end text-2xl font-bold" data-testid="collect">{formatMoney(q.retail, locale)}</dd>
              <dt className="text-zinc-600 dark:text-zinc-400">{t('walletCost')}</dt>
              <dd className="text-end">{formatMoney(q.walletCost, locale)}</dd>
            </dl>
          )}
          {short && <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400">{t('insufficient')}</p>}
          {!short && <InlineError error={submit.error} />}
          <Button onClick={() => submit.mutate()} disabled={!qtyOk || submit.isPending} className="min-h-14 text-base">
            {submit.isPending ? t('selling') : t('sell')}
          </Button>
        </Card>
      )}
    </>
  );
}
