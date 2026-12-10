'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { getLoginSummary, getNetworkUsage, getVpnReport, setRemoteAccess } from '@/lib/admin-api';
import type { TunnelItem, TunnelStatus } from '@/lib/admin-types';
import { describeBytes } from '@/lib/format';
import { addDays, khartoumDay } from '@/lib/khartoum';
import { ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card } from '@/components/ui/ui';
import { CopyButton } from '@/components/portal/copy-button';
import { useMe, useScope } from './auth';
import { NeedsTenant } from './shell';

const TONE: Record<TunnelStatus, 'good' | 'warn' | 'bad' | 'neutral'> = { connected: 'good', stale: 'warn', down: 'bad', never: 'neutral', unknown: 'neutral' };

function useBytes() {
  const u = useTranslations('Admin.units');
  return (n: number) => {
    const b = describeBytes(n);
    return u(b.unit, { value: b.value });
  };
}

function Remote({ d, owner }: { d: TunnelItem; owner: boolean }) {
  const t = useTranslations('Admin.monitoring');
  const qc = useQueryClient();
  const r = d.remoteAccess;
  const refresh = () => void qc.invalidateQueries({ queryKey: ['vpn'] });
  const on = useMutation({ mutationFn: () => setRemoteAccess(d.id, { enabled: true, minutes: 60 }), onSuccess: refresh });
  const off = useMutation({ mutationFn: () => setRemoteAccess(d.id, { enabled: false }), onSuccess: refresh });
  if (r.enabled && r.address) {
    return (
      <div className="flex flex-col gap-1 rounded-xl bg-amber-50 p-2 text-sm dark:bg-amber-950">
        <p>{t('winboxOpen', { minutes: Math.max(1, Math.round(r.remainingSeconds / 60)) })}</p>
        <div className="flex items-center gap-2"><bdi dir="ltr" className="font-mono">{r.address}</bdi><CopyButton value={r.address} label={r.address} /></div>
        {owner && <Button variant="secondary" onClick={() => off.mutate()} disabled={off.isPending}>{t('winboxOff')}</Button>}
        <InlineError error={off.error} />
      </div>
    );
  }
  if (!owner) return null;
  return (
    <div className="flex flex-col gap-1">
      <Button variant="secondary" onClick={() => on.mutate()} disabled={on.isPending || !r.configured}>{t('winboxOn')}</Button>
      {!r.configured && <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('winboxNotConfigured')}</p>}
      <InlineError error={on.error} />
    </div>
  );
}

function Tunnels({ owner }: { owner: boolean }) {
  const t = useTranslations('Admin.monitoring');
  const locale = useLocale();
  const bytes = useBytes();
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['vpn', tenantId], queryFn: () => getVpnReport(tenantId), refetchInterval: 30_000 });
  return (
    <section aria-labelledby="vpn-h" className="flex flex-col gap-2">
      <h2 id="vpn-h" className="text-lg font-semibold">{t('tunnels')}</h2>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && (
        <>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('tunnelSummary', { connected: q.data.connected, total: q.data.total })}</p>
          <ul className="flex flex-col gap-2">
            {q.data.items.map((d) => (
              <li key={d.id}>
                <Card className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{d.shortname}</p>
                    <Badge tone={TONE[d.status]}>{t(`status.${d.status}`)}</Badge>
                  </div>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    {d.handshakeAgeSeconds === null ? t('noHandshake') : t('handshake', { seconds: d.handshakeAgeSeconds })}
                    {d.rxBytes !== null && d.txBytes !== null ? ` · ↓ ${bytes(d.rxBytes)} ↑ ${bytes(d.txBytes)}` : ''}
                  </p>
                  <Remote d={d} owner={owner} />
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
      <span hidden>{locale}</span>
    </section>
  );
}

function Traffic({ from, to }: { from: string; to: string }) {
  const t = useTranslations('Admin.monitoring');
  const bytes = useBytes();
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['network', tenantId, from, to], queryFn: () => getNetworkUsage({ tenantId, from, to }), retry: false });
  if (!q.data) return null;
  return (
    <section aria-labelledby="net-h" className="flex flex-col gap-2">
      <h2 id="net-h" className="text-lg font-semibold">{t('traffic')}</h2>
      <Card className="text-sm">
        {t('trafficTotals', { sessions: q.data.totals.sessions, down: bytes(q.data.totals.outputOctets), up: bytes(q.data.totals.inputOctets) })}
      </Card>
      <ul className="flex flex-col gap-1 text-sm">
        {q.data.devices.map((d) => (
          <li key={d.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-zinc-200 px-3 py-2 dark:border-zinc-800">
            <span className="font-medium">{d.shortname}</span>
            <span>{t('deviceTraffic', { users: d.users, down: bytes(d.outputOctets), up: bytes(d.inputOctets) })}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Logins({ from, to }: { from: string; to: string }) {
  const t = useTranslations('Admin.monitoring');
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['login-summary', tenantId, from, to], queryFn: () => getLoginSummary({ tenantId, from, to }), retry: false });
  if (!q.data) return null;
  const { totals, topRejectedAccounts } = q.data;
  return (
    <section aria-labelledby="log-h" className="flex flex-col gap-2">
      <h2 id="log-h" className="text-lg font-semibold">{t('logins')}</h2>
      <dl className="grid grid-cols-2 gap-3">
        <Card><dt className="text-sm text-zinc-600 dark:text-zinc-400">{t('accepted')}</dt><dd className="text-lg font-semibold" data-testid="accepted">{totals.accepted}</dd></Card>
        <Card><dt className="text-sm text-zinc-600 dark:text-zinc-400">{t('rejected')}</dt><dd className="text-lg font-semibold" data-testid="rejected">{totals.rejected}</dd></Card>
      </dl>
      {topRejectedAccounts.length > 0 && (
        <Card>
          <h3 className="mb-1 text-sm font-semibold">{t('topRejected')}</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {topRejectedAccounts.map((a) => <li key={a.username} className="flex justify-between"><bdi dir="ltr" className="font-mono">{a.username}</bdi><span>{a.rejected}</span></li>)}
          </ul>
        </Card>
      )}
    </section>
  );
}

function Monitoring() {
  const t = useTranslations('Admin.monitoring');
  const me = useMe();
  const today = khartoumDay();
  const from = addDays(today, -6);
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <Tunnels owner={me.data?.role === 'SUPER_ADMIN'} />
      <Traffic from={from} to={today} />
      <Logins from={from} to={today} />
    </>
  );
}

export function MonitoringScreen() {
  return (
    <NeedsTenant>
      <Monitoring />
    </NeedsTenant>
  );
}
