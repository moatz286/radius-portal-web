'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { listResellers, listTransactions, listUsers, refundSale } from '@/lib/admin-api';
import type { Transaction, TransactionType } from '@/lib/admin-types';
import { formatMoney } from '@/lib/format';
import { formatDateTime } from '@/lib/khartoum';
import { Modal } from '@/components/ui/modal';
import { LoadMore } from '@/components/ui/load-more';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

const TYPES: TransactionType[] = ['TOPUP', 'VOUCHER_SALE', 'ONLINE_SALE', 'REFUND', 'ADJUSTMENT'];

function Row({ tx, reseller, cashier }: { tx: Transaction; reseller: string; cashier: string | null }) {
  const t = useTranslations('Admin.ledger');
  const tc = useTranslations('Admin');
  const locale = useLocale();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const refund = useMutation({
    mutationFn: () => refundSale(tx.id),
    onSuccess: () => {
      setConfirm(false);
      void qc.invalidateQueries({ queryKey: ['transactions'] });
      void qc.invalidateQueries({ queryKey: ['resellers'] });
    },
  });
  const negative = Number(tx.amount) < 0;
  return (
    <li>
      <Card className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">
            {t(`type.${tx.type}`)}
            {tx.meta?.planCode && <> · <bdi dir="ltr">{tx.meta.planCode}</bdi>{tx.meta.quantity ? ` ×${tx.meta.quantity}` : ''}</>}
          </p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {reseller} · {formatDateTime(tx.createdAt, locale)}
            {tx.meta?.reason && ` · ${tx.meta.reason}`}
          </p>
          {cashier && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400" data-testid="cashier">
              {t('cashier')}: <bdi dir="ltr">{cashier}</bdi>
            </p>
          )}
          {tx.meta?.retailTotal && tx.type === 'VOUCHER_SALE' && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {t('retail', { amount: formatMoney(tx.meta.retailTotal, locale) })}
              {tx.meta.tender && ` · ${t('change', { amount: formatMoney(tx.meta.tender.change, locale) })}`}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <div className="text-end">
            <p className={negative ? 'font-semibold text-red-700 dark:text-red-400' : 'font-semibold text-emerald-800 dark:text-emerald-300'}>{formatMoney(tx.amount, locale)}</p>
            {tx.balanceAfter !== null && <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('balanceAfter')} {formatMoney(tx.balanceAfter, locale)}</p>}
          </div>
          {tx.status !== 'SUCCEEDED' && <Badge tone="warn">{tx.status}</Badge>}
          {tx.type === 'VOUCHER_SALE' && <Button variant="secondary" onClick={() => setConfirm(true)}>{t('refund')}</Button>}
        </div>
      </Card>
      {confirm && (
        <Modal title={t('refundTitle')} onClose={() => setConfirm(false)} closeLabel={tc('actions.close')}>
          <div className="flex flex-col gap-4">
            <p className="text-sm">{t('refundBody', { amount: formatMoney(String(Math.abs(Number(tx.amount))), locale) })}</p>
            <InlineError error={refund.error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirm(false)}>{tc('actions.cancel')}</Button>
              <Button variant="danger" onClick={() => refund.mutate()} disabled={refund.isPending}>{t('refund')}</Button>
            </div>
          </div>
        </Modal>
      )}
    </li>
  );
}

function Ledger() {
  const t = useTranslations('Admin.ledger');
  const { tenantId } = useScope();
  const [type, setType] = useState<TransactionType | ''>('');
  const [resellerId, setResellerId] = useState('');
  const [userId, setUserId] = useState('');
  const users = useQuery({ queryKey: ['users', tenantId], queryFn: () => listUsers(tenantId), staleTime: 5 * 60_000 });
  const resellers = useQuery({ queryKey: ['resellers', tenantId], queryFn: () => listResellers(tenantId) });
  const q = useInfiniteQuery({
    queryKey: ['transactions', tenantId, type, resellerId, userId],
    queryFn: ({ pageParam }) => listTransactions({ tenantId, type: type || undefined, resellerId: resellerId || undefined, userId: userId || undefined }, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  // A sale with no reseller is an admin's direct sale: the money went straight to the till, not through a wallet.
  const name = (id: string | null) => (id === null ? t('direct') : (resellers.data?.find((r) => r.id === id)?.name ?? '—'));
  const who = (id: string | null) => (id === null ? null : (users.data?.find((u) => u.id === id)?.email ?? null));
  return (
    <>
      <PageHeader title={t('title')} />
      <Card className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SelectField label={t('typeLabel')} value={type} onChange={(e) => setType(e.target.value as TransactionType | '')}>
          <option value="">{t('all')}</option>
          {TYPES.map((x) => <option key={x} value={x}>{t(`type.${x}`)}</option>)}
        </SelectField>
        <SelectField label={t('reseller')} value={resellerId} onChange={(e) => setResellerId(e.target.value)}>
          <option value="">{t('all')}</option>
          {resellers.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </SelectField>
        <SelectField label={t('cashierFilter')} value={userId} onChange={(e) => setUserId(e.target.value)}>
          <option value="">{t('all')}</option>
          {users.data?.map((u) => <option key={u.id} value={u.id}>{u.email}</option>)}
        </SelectField>
      </Card>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState title={t('empty')} />}
      <ul className="flex flex-col gap-2">{items.map((tx) => <Row key={tx.id} tx={tx} reseller={name(tx.resellerId)} cashier={who(tx.createdBy)} />)}</ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
    </>
  );
}

export function LedgerScreen() {
  return (
    <NeedsTenant>
      <Ledger />
    </NeedsTenant>
  );
}
