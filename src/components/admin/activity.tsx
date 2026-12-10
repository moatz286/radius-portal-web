'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { listAuditLogs } from '@/lib/admin-api';
import type { AuditEntry } from '@/lib/admin-types';
import { formatDateTime } from '@/lib/khartoum';
import { LoadMore } from '@/components/ui/load-more';
import { EmptyState, ErrorState, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

const ENTITIES = ['Voucher', 'VoucherBatch', 'Plan', 'Subscriber', 'Expense', 'Reseller', 'NasDevice', 'Tenant'];

function Entry({ e }: { e: AuditEntry }) {
  const t = useTranslations('Admin.activity');
  const locale = useLocale();
  const meta = e.meta && Object.keys(e.meta).length > 0 ? JSON.stringify(e.meta, null, 2) : null;
  return (
    <li>
      <Card className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span dir="ltr" className="font-mono text-sm font-semibold">{e.action}</span>
          <span className="text-sm text-zinc-600 dark:text-zinc-400">{formatDateTime(e.at, locale)}</span>
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {t('by')} <bdi dir="ltr">{e.actorEmail ?? e.actor}</bdi> · {e.entity}
          {e.entityId ? <> · <bdi dir="ltr">{e.entityId.slice(0, 8)}</bdi></> : null}
        </p>
        {meta && (
          <details className="text-sm">
            <summary className="cursor-pointer">{t('details')}</summary>
            <pre dir="ltr" className="mt-1 overflow-x-auto rounded-lg bg-zinc-100 p-2 text-xs dark:bg-zinc-800">{meta}</pre>
          </details>
        )}
      </Card>
    </li>
  );
}

function Activity() {
  const t = useTranslations('Admin.activity');
  const { tenantId } = useScope();
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');
  const [debounced, setDebounced] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebounced(action.trim()), 300);
    return () => clearTimeout(id);
  }, [action]);
  const q = useInfiniteQuery({
    queryKey: ['audit-logs', tenantId, entity, debounced, from, to],
    queryFn: ({ pageParam }) => listAuditLogs({ tenantId, entity: entity || undefined, action: debounced || undefined, from: from || undefined, to: to || undefined }, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <Card className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <SelectField label={t('entity')} value={entity} onChange={(e) => setEntity(e.target.value)}>
          <option value="">{t('all')}</option>
          {ENTITIES.map((x) => <option key={x} value={x}>{x}</option>)}
        </SelectField>
        <TextField label={t('action')} hint={t('actionHint')} ltr value={action} maxLength={60} onChange={(e) => setAction(e.target.value)} />
        <TextField label={t('from')} type="date" ltr max={to || undefined} value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField label={t('to')} type="date" ltr min={from || undefined} value={to} onChange={(e) => setTo(e.target.value)} />
      </Card>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState title={t('empty')} />}
      <ul className="flex flex-col gap-2">{items.map((e) => <Entry key={e.id} e={e} />)}</ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
    </>
  );
}

export function ActivityScreen() {
  return (
    <NeedsTenant>
      <Activity />
    </NeedsTenant>
  );
}
