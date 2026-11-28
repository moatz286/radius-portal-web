'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { getWallet } from '@/lib/admin-api';
import { formatMoney } from '@/lib/format';
import { formatDateTime } from '@/lib/khartoum';
import { EmptyState, ErrorState, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Card } from '@/components/ui/ui';
import { useCallback } from 'react';
import { TopUpCard } from './topup';

export function WalletScreen() {
  const t = useTranslations('Pos.wallet');
  const tl = useTranslations('Admin.ledger');
  const locale = useLocale();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['wallet'], queryFn: getWallet });
  // A top-up the provider approved changes the balance: read it again.
  const paid = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['wallet'] });
    void qc.invalidateQueries({ queryKey: ['transactions'] });
  }, [qc]);
  return (
    <>
      <PageHeader title={t('title')} />
      {q.isPending && <LoadingBlock rows={3} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Card className="col-span-2"><p className="text-sm text-zinc-600 dark:text-zinc-400">{t('available')}</p><p className="text-3xl font-bold">{formatMoney(q.data.available, locale)}</p></Card>
            <Card><p className="text-sm text-zinc-600 dark:text-zinc-400">{t('balance')}</p><p className="text-lg font-semibold">{formatMoney(q.data.balance, locale)}</p></Card>
            <Card><p className="text-sm text-zinc-600 dark:text-zinc-400">{t('credit')}</p><p className="text-lg font-semibold">{formatMoney(q.data.creditLimit, locale)}</p></Card>
            <Card className="col-span-2"><p className="text-sm text-zinc-600 dark:text-zinc-400">{t('discount')}</p><p dir="ltr" className="text-start text-lg font-semibold">{q.data.discountPct}%</p></Card>
          </div>
          <TopUpCard onPaid={paid} />
          <h2 className="text-lg font-semibold">{t('recent')}</h2>
          {q.data.recent.length === 0 && <EmptyState title={t('noRecent')} />}
          <ul className="flex flex-col gap-2">
            {q.data.recent.map((x) => (
              <li key={x.id}>
                <Card className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{tl(`type.${x.type}`)}</p>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400">{formatDateTime(x.createdAt, locale)}</p>
                  </div>
                  <p className={Number(x.amount) < 0 ? 'font-semibold text-red-700 dark:text-red-400' : 'font-semibold text-emerald-800 dark:text-emerald-300'}>{formatMoney(x.amount, locale)}</p>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
