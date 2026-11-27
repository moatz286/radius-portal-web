'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { listTransactions, listVouchers } from '@/lib/admin-api';
import type { Transaction } from '@/lib/admin-types';
import { formatMoney } from '@/lib/format';
import { formatTime, khartoumDay } from '@/lib/khartoum';
import { shiftTotals, type ShiftSale } from '@/lib/shift';
import { loadPrintPrefs } from '@/lib/printing/rawbt';
import { VoucherSheet, printVouchers, type SheetInfo } from '@/components/print/voucher-sheet';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, TextField } from '@/components/ui/ui';

/** Reads the newest transactions, page by page, until it has passed the start of the chosen day (at most 20 pages). */
async function loadDay(day: string): Promise<Transaction[]> {
  const all: Transaction[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 20; i++) {
    const page = await listTransactions({}, cursor, 200);
    all.push(...page.items);
    const oldest = page.items.at(-1);
    if (!page.nextCursor || !oldest || khartoumDay(new Date(oldest.createdAt)) < day) break;
    cursor = page.nextCursor;
  }
  return all;
}

function Reprint({ sale }: { sale: ShiftSale }) {
  const t = useTranslations('Pos.shift');
  const [info, setInfo] = useState<SheetInfo | null>(null);
  const go = useMutation({
    mutationFn: async () => {
      const page = await listVouchers({ batchId: sale.tx.batchId ?? undefined }, undefined, 200);
      const prefs = loadPrintPrefs();
      const next: SheetInfo = { codes: page.items.map((v) => v.code).sort(), layout: prefs.layout, planCode: sale.tx.meta?.planCode ?? '', planName: '', price: sale.tx.meta?.unitPrice ?? '0' };
      setInfo(next);
      // The sheet must be in the page before the browser prints it.
      setTimeout(() => printVouchers(next, prefs.mode), 50);
    },
  });
  if (!sale.tx.batchId) return null;
  return (
    <>
      <Button variant="secondary" onClick={() => go.mutate()} disabled={go.isPending}>{t('reprint')}</Button>
      <InlineError error={go.error} />
      {info && <VoucherSheet info={info} />}
    </>
  );
}

export function ShiftScreen() {
  const t = useTranslations('Pos.shift');
  const locale = useLocale();
  const today = khartoumDay();
  const [day, setDay] = useState(today);
  const dayOk = /^\d{4}-\d{2}-\d{2}$/.test(day) && day <= today;
  const q = useQuery({ queryKey: ['transactions', 'shift', day], queryFn: () => loadDay(day), enabled: dayOk });
  const totals = q.data ? shiftTotals(q.data, day) : null;
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <Card>
        <TextField label={t('day')} type="date" ltr max={today} value={day} onChange={(e) => setDay(e.target.value)} />
      </Card>
      {q.isPending && dayOk && <LoadingBlock rows={3} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {totals && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Card className="col-span-2"><p className="text-sm text-zinc-600 dark:text-zinc-400">{t('cash')}</p><p className="text-3xl font-bold" data-testid="shift-cash">{formatMoney(totals.retail, locale)}</p></Card>
            <Card><p className="text-sm text-zinc-600 dark:text-zinc-400">{t('sales')}</p><p className="text-2xl font-semibold" data-testid="shift-count">{totals.count}</p></Card>
            <Card><p className="text-sm text-zinc-600 dark:text-zinc-400">{t('vouchers')}</p><p className="text-2xl font-semibold" data-testid="shift-vouchers">{totals.vouchers}</p></Card>
            <Card className="col-span-2"><p className="text-sm text-zinc-600 dark:text-zinc-400">{t('walletCost')}</p><p className="text-lg font-semibold">{formatMoney(totals.walletCost, locale)}</p></Card>
          </div>
          {totals.sales.length === 0 && <EmptyState title={t('empty')} />}
          <ul className="flex flex-col gap-2">
            {totals.sales.map((s) => (
              <li key={s.tx.id}>
                <Card className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold"><bdi dir="ltr">{s.tx.meta?.planCode ?? '—'}</bdi> × {s.quantity}</p>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400">{formatTime(s.tx.createdAt, locale)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{formatMoney(s.retail, locale)}</span>
                    {s.refunded ? <Badge tone="bad">{t('refunded')}</Badge> : <Reprint sale={s} />}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
