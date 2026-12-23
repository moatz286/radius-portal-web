'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { listLoginAttempts } from '@/lib/admin-api';
import type { LoginAttempt } from '@/lib/admin-types';
import { formatDateTime } from '@/lib/khartoum';
import { LoadMore } from '@/components/ui/load-more';
import { EmptyState, ErrorState, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Card, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

const REASONS = ['unknown_account', 'replaced', 'deleted', 'disabled', 'expired', 'depleted', 'refunded', 'other_device', 'check_password'];

function Row({ a }: { a: LoginAttempt }) {
  const t = useTranslations('Admin.logins');
  const locale = useLocale();
  return (
    <li>
      <Card className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span dir="ltr" className="font-mono font-semibold">{a.username}</span>
          <Badge tone={a.accepted ? 'good' : 'bad'}>{a.accepted ? t('accepted') : t('rejected')}</Badge>
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {formatDateTime(a.at, locale)}
          {a.device && <> · <bdi dir="ltr">{a.device}</bdi></>}
          {a.mac && <> · <bdi dir="ltr" className="font-mono">{a.mac}</bdi></>}
        </p>
        {a.reason && REASONS.includes(a.reason) && <p className="text-sm font-medium text-red-700 dark:text-red-400">{t(`reason.${a.reason}` as 'reason.expired')}</p>}
        <p className="text-sm">
          {a.account ? t('account', { kind: t(a.account.kind), status: a.account.status, plan: a.account.planCode ?? '—' }) : t('unknown')}
        </p>
      </Card>
    </li>
  );
}

function Logins() {
  const t = useTranslations('Admin.logins');
  const { tenantId } = useScope();
  const [username, setUsername] = useState('');
  const [result, setResult] = useState<'' | 'accepted' | 'rejected'>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const filter = { tenantId, username: username.trim() || undefined, result: result || undefined, from: from || undefined, to: to || undefined };
  const q = useInfiniteQuery({
    queryKey: ['logins', filter],
    queryFn: ({ pageParam }) => listLoginAttempts(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <div className="grid gap-3 md:grid-cols-4">
        <TextField label={t('name')} ltr value={username} onChange={(e) => setUsername(e.target.value)} />
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t('result')}
          <select className="min-h-11 rounded-xl border border-zinc-300 bg-white px-3 dark:border-zinc-700 dark:bg-zinc-900" value={result} onChange={(e) => setResult(e.target.value as typeof result)}>
            <option value="">{t('all')}</option>
            <option value="accepted">{t('accepted')}</option>
            <option value="rejected">{t('rejected')}</option>
          </select>
        </label>
        <TextField label={t('from')} type="date" ltr value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField label={t('to')} type="date" ltr value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState title={t('empty')} hint={t('emptyHint')} />}
      <ul className="flex flex-col gap-2">{items.map((a) => <Row key={a.id} a={a} />)}</ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
    </>
  );
}

export function LoginsScreen() {
  return (
    <NeedsTenant>
      <Logins />
    </NeedsTenant>
  );
}
