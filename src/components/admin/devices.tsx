'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { listNas } from '@/lib/admin-api';
import { formatDateTime } from '@/lib/khartoum';
import { EmptyState, ErrorState, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Card } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

/** A device that has not been heard from in this long is shown as silent. */
const SILENT_AFTER_MS = 15 * 60_000;

function Devices() {
  const t = useTranslations('Admin.devices');
  const locale = useLocale();
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['nas', tenantId], queryFn: () => listNas(tenantId), refetchInterval: 60_000 });
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} hint={t('emptyHint')} />}
      <ul className="flex flex-col gap-2">
        {q.data?.map((d) => {
          const seen = d.lastSeenAt ? Date.parse(d.lastSeenAt) : null;
          const alive = seen !== null && q.dataUpdatedAt - seen < SILENT_AFTER_MS;
          return (
            <li key={d.id}>
              <Card className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold"><bdi dir="ltr">{d.shortname}</bdi></p>
                  <div className="flex gap-2">
                    {!d.isActive && <Badge tone="bad">{t('disabled')}</Badge>}
                    <Badge tone={alive ? 'good' : 'warn'}>{alive ? t('online') : t('silent')}</Badge>
                  </div>
                </div>
                <p dir="ltr" className="text-start font-mono text-sm">{d.tunnelIp}</p>
                {d.description && <p className="text-sm text-zinc-600 dark:text-zinc-400">{d.description}</p>}
                <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('lastSeen')}: {d.lastSeenAt ? formatDateTime(d.lastSeenAt, locale) : t('never')}</p>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function DevicesScreen() {
  return (
    <NeedsTenant>
      <Devices />
    </NeedsTenant>
  );
}
