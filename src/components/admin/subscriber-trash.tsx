'use client';

import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '@/i18n/navigation';
import { listTrash, purgeTrash, restoreFromTrash } from '@/lib/admin-api';
import { formatDateTime } from '@/lib/khartoum';
import { LoadMore } from '@/components/ui/load-more';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Button, Card, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

function Trash() {
  const t = useTranslations('Admin.trash');
  const tc = useTranslations('Admin');
  const locale = useLocale();
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [asking, setAsking] = useState<null | 'purge' | 'empty'>(null);
  const q = useInfiniteQuery({
    queryKey: ['subscribers', 'trash', tenantId, search],
    queryFn: ({ pageParam }) => listTrash(search.trim(), pageParam, tenantId),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const days = q.data?.pages[0]?.retentionDays ?? 30;
  const after = () => {
    setPicked([]);
    setAsking(null);
    void qc.invalidateQueries({ queryKey: ['subscribers'] });
  };
  const restore = useMutation({ mutationFn: () => restoreFromTrash(picked, tenantId), onSuccess: after });
  const purge = useMutation({ mutationFn: () => purgeTrash(asking === 'empty' ? { all: true } : { ids: picked }, tenantId), onSuccess: after });
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <>
      <Link href="/subscribers" className="self-start text-sm text-emerald-800 underline dark:text-emerald-300">{t('back')}</Link>
      <PageHeader title={t('title')} subtitle={t('subtitle', { days })} actions={<Button variant="danger" onClick={() => setAsking('empty')} disabled={items.length === 0}>{t('empty')}</Button>} />
      <Card><TextField label={t('search')} type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></Card>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState title={t('none')} hint={t('noneHint')} />}
      <ul className="flex flex-col gap-2">
        {items.map((s) => (
          <li key={s.id} className="flex items-center gap-2">
            <input type="checkbox" checked={picked.includes(s.id)} onChange={() => toggle(s.id)} aria-label={t('select', { name: s.fullName })} className="h-5 w-5 shrink-0" />
            <Card className="min-w-0 flex-1">
              <p className="truncate font-semibold">{s.fullName} <bdi dir="ltr" className="font-mono text-sm text-zinc-500">{s.username}</bdi></p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('deletedOn', { date: formatDateTime(s.trashedAt, locale) })} · {t('goneOn', { date: formatDateTime(s.purgeAt, locale) })}</p>
            </Card>
          </li>
        ))}
      </ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
      {picked.length > 0 && (
        <Card className="sticky bottom-2 z-20 flex flex-wrap items-center justify-between gap-2 border-emerald-600 shadow-lg">
          <p className="text-sm font-semibold">{t('selected', { count: picked.length })}</p>
          <div className="flex gap-2">
            <Button onClick={() => restore.mutate()} disabled={restore.isPending}>{t('restore')}</Button>
            <Button variant="danger" onClick={() => setAsking('purge')}>{t('purge')}</Button>
          </div>
        </Card>
      )}
      <InlineError error={restore.error} />
      {asking && (
        <Modal title={asking === 'empty' ? t('empty') : t('purge')} onClose={() => setAsking(null)} closeLabel={tc('actions.close')}>
          <div className="flex flex-col gap-4">
            <p className="text-sm">{asking === 'empty' ? t('emptyBody') : t('purgeBody', { count: picked.length })}</p>
            <InlineError error={purge.error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAsking(null)}>{tc('actions.cancel')}</Button>
              <Button variant="danger" onClick={() => purge.mutate()} disabled={purge.isPending}>{asking === 'empty' ? t('empty') : t('purge')}</Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export function TrashScreen() {
  return (
    <NeedsTenant>
      <Trash />
    </NeedsTenant>
  );
}
