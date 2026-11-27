'use client';

import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { disconnectSession, listSessions } from '@/lib/admin-api';
import type { LiveSession } from '@/lib/admin-types';
import { describeBytes, formatSeconds } from '@/lib/format';
import { formatDateTime } from '@/lib/khartoum';
import { cleanCodeInput } from '@/lib/input';
import { Modal } from '@/components/ui/modal';
import { LoadMore } from '@/components/ui/load-more';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, TextField, cx } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

function Traffic({ bytes }: { bytes: number | null }) {
  const t = useTranslations('Admin.units');
  if (bytes === null) return <>—</>;
  const b = describeBytes(bytes);
  return <bdi dir="ltr">{t(b.unit, { value: b.value })}</bdi>;
}

function Row({ s, open }: { s: LiveSession; open: boolean }) {
  const t = useTranslations('Admin.sessions');
  const tc = useTranslations('Admin');
  const locale = useLocale();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const [queued, setQueued] = useState(false);
  const kick = useMutation({
    mutationFn: () => disconnectSession(s.id),
    onSuccess: () => {
      setConfirm(false);
      setQueued(true);
      void qc.invalidateQueries({ queryKey: ['sessions'] });
    },
  });
  return (
    <li className="rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span dir="ltr" className="font-mono text-lg font-semibold">{s.voucher ?? '—'}</span>
        {s.planCode && <Badge>{s.planCode}</Badge>}
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-zinc-600 dark:text-zinc-400">{t('device')}</dt>
        <dd dir="ltr" className="text-start">{s.device.name ?? s.device.address}</dd>
        <dt className="text-zinc-600 dark:text-zinc-400">{t('ip')}</dt>
        <dd dir="ltr" className="text-start">{s.ip ?? '—'}</dd>
        <dt className="text-zinc-600 dark:text-zinc-400">{t('mac')}</dt>
        <dd dir="ltr" className="text-start font-mono">{s.mac ?? '—'}</dd>
        <dt className="text-zinc-600 dark:text-zinc-400">{t('started')}</dt>
        <dd>{formatDateTime(s.startedAt, locale)}</dd>
        {!open && (
          <>
            <dt className="text-zinc-600 dark:text-zinc-400">{t('stopped')}</dt>
            <dd>{formatDateTime(s.stoppedAt, locale)}</dd>
          </>
        )}
        <dt className="text-zinc-600 dark:text-zinc-400">{t('time')}</dt>
        <dd dir="ltr" className="text-start">{s.seconds === null ? '—' : formatSeconds(s.seconds)}</dd>
        <dt className="text-zinc-600 dark:text-zinc-400">{t('download')}</dt>
        <dd><Traffic bytes={s.outputOctets} /></dd>
        <dt className="text-zinc-600 dark:text-zinc-400">{t('upload')}</dt>
        <dd><Traffic bytes={s.inputOctets} /></dd>
      </dl>
      {open && (
        <div className="mt-2 flex items-center gap-3">
          <Button variant="danger" onClick={() => setConfirm(true)} disabled={queued}>
            {t('disconnect')}
          </Button>
          {queued && <span role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{t('queued')}</span>}
        </div>
      )}
      {confirm && (
        <Modal title={t('disconnectTitle')} onClose={() => setConfirm(false)} closeLabel={tc('actions.close')}>
          <div className="flex flex-col gap-4">
            <p className="text-sm">{t('disconnectBody', { code: s.voucher ?? '' })}</p>
            <InlineError error={kick.error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirm(false)}>{tc('actions.cancel')}</Button>
              <Button variant="danger" onClick={() => kick.mutate()} disabled={kick.isPending}>{t('disconnect')}</Button>
            </div>
          </div>
        </Modal>
      )}
    </li>
  );
}

function Sessions() {
  const t = useTranslations('Admin.sessions');
  const { tenantId } = useScope();
  const [state, setState] = useState<'open' | 'closed'>('open');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(id);
  }, [search]);
  const q = useInfiniteQuery({
    queryKey: ['sessions', tenantId, state, debounced],
    queryFn: ({ pageParam }) => listSessions({ tenantId, state, username: debounced || undefined }, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
    refetchInterval: state === 'open' ? 30_000 : false,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <>
      <PageHeader title={t('title')} subtitle={state === 'open' ? t('refreshing') : undefined} />
      <div role="tablist" aria-label={t('title')} className="flex gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
        {(['open', 'closed'] as const).map((s) => (
          <button key={s} role="tab" type="button" aria-selected={state === s} onClick={() => setState(s)} className={cx('min-h-10 flex-1 rounded-lg px-3 text-sm font-medium', state === s ? 'bg-white shadow dark:bg-zinc-950' : 'text-zinc-600 dark:text-zinc-400')}>
            {t(`tab.${s}`)}
          </button>
        ))}
      </div>
      <Card>
        <TextField label={t('search')} ltr value={search} onChange={(e) => setSearch(cleanCodeInput(e.target.value).slice(0, 20))} />
      </Card>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState title={debounced ? t('noMatches') : state === 'open' ? t('emptyOpen') : t('emptyClosed')} />}
      <ul className="flex flex-col gap-2">
        {items.map((s) => (
          <Row key={s.id} s={s} open={state === 'open'} />
        ))}
      </ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
    </>
  );
}

export function SessionsScreen() {
  return (
    <NeedsTenant>
      <Sessions />
    </NeedsTenant>
  );
}
