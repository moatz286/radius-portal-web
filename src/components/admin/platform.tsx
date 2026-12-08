'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { getPlatformOverview } from '@/lib/admin-api';
import type { PlatformOverview, PlatformProvider } from '@/lib/admin-types';
import { formatMoney } from '@/lib/format';
import { formatDateTime } from '@/lib/khartoum';
import { Badge, Button, Card } from '@/components/ui/ui';
import { EmptyState, ErrorState, LoadingBlock, PageHeader } from '@/components/ui/states';
import { useScope } from './auth';
import { NeedsTenant } from './shell';
import { OwnerAccountCard } from './provider-payments';
import { PaymentSettingsCard, UsersCard } from './settings';
import { RemindersCard } from './settings-reminders';
import { StaffRolesCard } from './settings-roles';
import { CustomerAppCard, GroupsCard } from './settings-subscribers';

type Tone = 'good' | 'warn' | 'bad' | 'neutral';
const RING: Record<Tone, string> = {
  good: 'border-emerald-300 dark:border-emerald-900',
  warn: 'border-amber-300 dark:border-amber-900',
  bad: 'border-red-300 dark:border-red-900',
  neutral: '',
};

function Stat({ label, value, hint, tone = 'neutral' }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: Tone }) {
  return (
    <Card className={`h-full ${RING[tone]}`}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {hint && <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{hint}</p>}
    </Card>
  );
}

function Totals({ data }: { data: PlatformOverview }) {
  const t = useTranslations('Admin.platform.totals');
  const locale = useLocale();
  const x = data.totals;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label={t('providers')} value={x.providers} hint={t('providersHint', { active: x.active, suspended: x.suspended })} />
      <Stat label={t('subscribers')} value={x.subscribers} />
      <Stat label={t('owing')} value={formatMoney(x.owing, locale)} tone={Number(x.owing) > 0 ? 'warn' : 'neutral'} />
      <Stat label={t('overdue')} value={x.overdue} tone={x.overdue > 0 ? 'bad' : 'good'} />
    </div>
  );
}

function Health({ data }: { data: PlatformOverview }) {
  const t = useTranslations('Admin.platform.health');
  const { database, redis, devices, backlog } = data.health;
  const probe = (p: PlatformOverview['health']['database']) => ({
    value: p.status === 'up' ? t('up') : p.status === 'down' ? t('down') : t('notConfigured'),
    hint: p.ms === null ? undefined : t('ms', { ms: p.ms }),
    tone: (p.status === 'up' ? 'good' : p.status === 'down' ? 'bad' : 'neutral') as Tone,
  });
  const db = probe(database);
  const rd = probe(redis);
  const age = backlog.oldestCommandSeconds < 60 ? t('seconds', { n: backlog.oldestCommandSeconds }) : t('minutes', { n: Math.round(backlog.oldestCommandSeconds / 60) });
  const count = (n: number, bad: Tone = 'warn'): Tone => (n > 0 ? bad : 'good');
  return (
    <section aria-labelledby="health">
      <h2 id="health" className="mb-2 text-lg font-semibold">{t('title')}</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('database')} value={db.value} hint={db.hint} tone={db.tone} />
        <Stat label={t('redis')} value={rd.value} hint={rd.hint} tone={rd.tone} />
        <Stat label={t('devices')} value={t('devicesValue', { online: devices.online, total: devices.total })} hint={t('devicesHint', { offline: devices.offline, degraded: devices.degraded })} tone={devices.total === 0 ? 'neutral' : devices.offline > 0 ? 'warn' : 'good'} />
        <Stat label={t('commands')} value={backlog.commandsPending} hint={backlog.commandsPending > 0 ? t('commandsHint', { age }) : t('clear')} tone={backlog.oldestCommandSeconds > 300 ? 'bad' : count(backlog.commandsPending)} />
        <Stat label={t('commandsFailed')} value={backlog.commandsFailed24h} tone={count(backlog.commandsFailed24h)} />
        <Stat label={t('messages')} value={backlog.messagesPending} tone="neutral" />
        <Stat label={t('messagesFailed')} value={backlog.messagesFailed24h} tone={count(backlog.messagesFailed24h)} />
        <Stat label={t('receipts')} value={backlog.receiptsPending} tone={count(backlog.receiptsPending)} />
        <Stat label={t('callbacks')} value={backlog.callbacksRejected24h} tone={count(backlog.callbacksRejected24h)} />
      </div>
    </section>
  );
}

function Provider({ p }: { p: PlatformProvider }) {
  const t = useTranslations('Admin.platform.providers');
  const locale = useLocale();
  const { tenantId, setTenantId } = useScope();
  const of = (u: { used: number; limit: number | null }) => `${u.used} / ${u.limit ?? t('unlimited')}`;
  return (
    <li>
      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-semibold">{p.name}</p>
            <p dir="ltr" className="text-sm text-zinc-600 dark:text-zinc-400">{p.slug}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone={p.status === 'ACTIVE' ? 'good' : 'bad'}>{t(`status.${p.status}`)}</Badge>
            {p.suspendedForDebt && <Badge tone="bad">{t('suspendedDebt')}</Badge>}
            <Badge tone={Number(p.owing) === 0 ? 'good' : p.overdue ? 'bad' : 'warn'}>
              {Number(p.owing) === 0 ? t('paid') : `${p.overdue ? `${t('overdue')}: ` : `${t('owing')}: `}${formatMoney(p.owing, locale)}`}
            </Badge>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm sm:grid-cols-4">
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('package')}</dt><dd className="font-medium">{p.tier ? `${p.tier}${p.price ? ` · ${formatMoney(p.price, locale)}` : ''}` : t('noPackage')}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('subscribers')}</dt><dd className="font-medium" dir="ltr">{of(p.subscribers)}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('servers')}</dt><dd className="font-medium" dir="ltr">{of(p.servers)}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('devices')}</dt><dd className="font-medium" dir="ltr">{p.devices.online} / {p.devices.total}</dd></div>
        </dl>
        <div>
          <Button variant={tenantId === p.id ? 'primary' : 'secondary'} onClick={() => setTenantId(p.id)} aria-pressed={tenantId === p.id}>
            {tenantId === p.id ? t('working') : t('workIn')}
          </Button>
        </div>
      </Card>
    </li>
  );
}

export function PlatformScreen() {
  const t = useTranslations('Admin.platform');
  const tg = useTranslations('Admin.shell');
  const locale = useLocale();
  const { user } = useScope();
  const owner = user.role === 'SUPER_ADMIN';
  const q = useQuery({ queryKey: ['platform'], queryFn: getPlatformOverview, enabled: owner, refetchInterval: 30_000 });
  // The platform owner's page. The menu hides it from everyone else and the API refuses them anyway.
  if (!owner) return <EmptyState title={tg('forbidden')} />;
  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={q.data ? `${t('subtitle')} ${t('updated', { at: formatDateTime(q.data.generatedAt, locale) })}` : t('subtitle')}
        actions={<Button variant="secondary" onClick={() => void q.refetch()} disabled={q.isFetching}>{t('refresh')}</Button>}
      />
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && (
        <>
          <Totals data={q.data} />
          <Health data={q.data} />
          <section aria-labelledby="providers">
            <h2 id="providers" className="mb-2 text-lg font-semibold">{t('providers.title')}</h2>
            {q.data.providers.length === 0 ? <EmptyState title={t('providers.empty')} /> : <ul className="flex flex-col gap-2">{q.data.providers.map((p) => <Provider key={p.id} p={p} />)}</ul>}
          </section>
        </>
      )}
      <OwnerAccountCard />
      <section aria-labelledby="options" className="flex flex-col gap-4">
        <div>
          <h2 id="options" className="text-lg font-semibold">{t('options.title')}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('options.help')}</p>
        </div>
        <NeedsTenant>
          <PaymentSettingsCard />
          <GroupsCard />
          <CustomerAppCard />
          <RemindersCard />
          <UsersCard />
          <StaffRolesCard />
        </NeedsTenant>
      </section>
    </>
  );
}
