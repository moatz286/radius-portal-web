'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { getOnlineProvider, listPaymentCallbacks, removeOnlineProvider, setOnlineProvider } from '@/lib/admin-api';
import { formatDateTime } from '@/lib/khartoum';
import { CopyButton } from '@/components/portal/copy-button';
import { Modal } from '@/components/ui/modal';
import { LoadMore } from '@/components/ui/load-more';
import { ErrorState, InlineError, LoadingBlock } from '@/components/ui/states';
import { Badge, Button, Card, SelectField } from '@/components/ui/ui';
import { useScope } from './auth';

const apiBase = () => (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, '');

function Callbacks({ tenantId }: { tenantId?: string }) {
  const t = useTranslations('Admin.gateway');
  const locale = useLocale();
  const [onlyRejected, setOnlyRejected] = useState(false);
  const q = useInfiniteQuery({
    queryKey: ['payment-callbacks', tenantId, onlyRejected],
    queryFn: ({ pageParam }) => listPaymentCallbacks({ tenantId, status: onlyRejected ? 'REJECTED' : undefined }, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t('callbacks')}</h3>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={onlyRejected} onChange={(e) => setOnlyRejected(e.target.checked)} />{t('onlyRejected')}</label>
      </div>
      {q.isPending && <LoadingBlock rows={1} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{onlyRejected ? t('noRejected') : t('noCallbacks')}</p>}
      <ul className="flex flex-col gap-2">
        {items.map((c) => (
          <li key={c.id} className="rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span dir="ltr" className="font-mono">{c.eventId}</span>
              <Badge tone={c.status === 'PROCESSED' ? 'good' : c.status === 'REJECTED' ? 'bad' : 'neutral'}>{c.status}</Badge>
            </div>
            <p className="text-zinc-600 dark:text-zinc-400">{formatDateTime(c.receivedAt, locale)}{c.error && <> · <bdi dir="ltr">{c.error}</bdi></>}</p>
            <details className="mt-1"><summary className="cursor-pointer text-zinc-600 dark:text-zinc-400">{t('rawBody')}</summary><pre dir="ltr" className="mt-1 max-h-48 overflow-auto overscroll-contain rounded-lg bg-zinc-100 p-2 text-xs dark:bg-zinc-800">{typeof c.body === 'string' ? c.body : JSON.stringify(c.body, null, 2)}</pre></details>
          </li>
        ))}
      </ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
    </div>
  );
}

/** Online payment gateway: the owner turns on a provider for the chosen provider (company), copies the callback address and the secret (shown once), and reads what came in. */
export function GatewayCard() {
  const t = useTranslations('Admin.gateway');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [choice, setChoice] = useState('');
  const [secret, setSecret] = useState<{ secret: string; url: string } | null>(null);
  const [confirm, setConfirm] = useState<'rotate' | 'off' | null>(null);
  const q = useQuery({ queryKey: ['gateway', tenantId], queryFn: () => getOnlineProvider(tenantId) });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['gateway'] });
  const turnOn = useMutation({
    mutationFn: (provider: string) => setOnlineProvider(provider, tenantId),
    onSuccess: (r) => { setConfirm(null); setSecret({ secret: r.secret, url: `${apiBase()}${r.webhookPath}` }); refresh(); },
  });
  const turnOff = useMutation({ mutationFn: () => removeOnlineProvider(tenantId), onSuccess: () => { setConfirm(null); refresh(); } });
  const d = q.data;
  const provider = choice || d?.availableProviders[0] || '';
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold">{t('title')}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('hint')}</p>
      </div>
      {q.isPending && <LoadingBlock rows={1} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {d && !d.configured && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <SelectField label={t('provider')} value={provider} onChange={(e) => setChoice(e.target.value)}>
              {d.availableProviders.map((p) => <option key={p} value={p}>{p}</option>)}
            </SelectField>
          </div>
          <Button onClick={() => turnOn.mutate(provider)} disabled={!provider || turnOn.isPending}>{t('turnOn')}</Button>
        </div>
      )}
      {d?.configured && d.webhookPath && (
        <>
          <p className="text-sm"><Badge tone="good">{t('on')}</Badge> <span dir="ltr" className="font-mono">{d.provider}</span></p>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0"><p className="text-sm text-zinc-600 dark:text-zinc-400">{t('callbackUrl')}</p><output dir="ltr" className="block select-all break-all font-mono text-sm">{apiBase()}{d.webhookPath}</output></div>
            <CopyButton value={`${apiBase()}${d.webhookPath}`} label={t('callbackUrl')} />
          </div>
          {confirm === null && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setConfirm('rotate')}>{t('newSecret')}</Button>
              <Button variant="secondary" onClick={() => setConfirm('off')}>{t('turnOff')}</Button>
            </div>
          )}
          {confirm && (
            <div role="alert" className="flex flex-col gap-2 rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950">
              <p>{confirm === 'rotate' ? t('rotateConfirm') : t('offConfirm')}</p>
              <div className="flex gap-2">
                {confirm === 'rotate'
                  ? <Button variant="danger" onClick={() => turnOn.mutate(d.provider!)} disabled={turnOn.isPending}>{t('confirmRotate')}</Button>
                  : <Button variant="danger" onClick={() => turnOff.mutate()} disabled={turnOff.isPending}>{t('confirmOff')}</Button>}
                <Button variant="secondary" onClick={() => setConfirm(null)}>{tc('actions.cancel')}</Button>
              </div>
            </div>
          )}
          <Callbacks tenantId={tenantId} />
        </>
      )}
      <InlineError error={turnOn.error ?? turnOff.error} />
      {secret && (
        <Modal title={t('secretTitle')} onClose={() => setSecret(null)} closeLabel={tc('actions.close')}>
          <div className="flex flex-col gap-3">
            <p className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-100">{t('secretOnce')}</p>
            <div className="flex items-center justify-between gap-3"><output dir="ltr" data-testid="gateway-secret" className="select-all break-all font-mono text-lg font-bold">{secret.secret}</output><CopyButton value={secret.secret} label={t('secret')} /></div>
            <div className="flex items-center justify-between gap-3"><output dir="ltr" className="select-all break-all font-mono text-sm">{secret.url}</output><CopyButton value={secret.url} label={t('callbackUrl')} /></div>
            <div className="flex justify-end"><Button onClick={() => setSecret(null)}>{t('savedIt')}</Button></div>
          </div>
        </Modal>
      )}
    </Card>
  );
}
