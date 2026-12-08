'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '@/i18n/navigation';
import { getBilling, getLimits, getSummary } from '@/lib/admin-api';
import { VOUCHER_STATUSES } from '@/lib/admin-types';
import { formatMoney } from '@/lib/format';
import { formatDateTime } from '@/lib/khartoum';
import { Card } from '@/components/ui/ui';
import { ErrorState, LoadingBlock, PageHeader } from '@/components/ui/states';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

function Tile({ label, value, href }: { label: string; value: React.ReactNode; href?: string }) {
  const body = (
    <Card className="h-full">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </Card>
  );
  return href ? (
    <Link href={href} className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-emerald-600">
      {body}
    </Link>
  ) : (
    body
  );
}

/** A reminder on the dashboard while the package is unpaid. */
function PaymentDue() {
  const t = useTranslations('Admin.billing');
  const locale = useLocale();
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['billing', tenantId], queryFn: () => getBilling(tenantId), staleTime: 60_000 });
  const [now] = useState(() => Date.now());
  if (!q.data?.billing || Number(q.data.owing) <= 0) return null;
  const late = q.data.nextDueAt !== null && new Date(q.data.nextDueAt).getTime() < now;
  return (
    <Link href="/billing" className={`block rounded-2xl border p-4 text-sm font-medium ${late ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200' : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200'}`}>
      {late ? t('bannerLate', { amount: formatMoney(q.data.owing, locale) }) : t('banner', { amount: formatMoney(q.data.owing, locale), at: formatDateTime(q.data.nextDueAt, locale) })}
    </Link>
  );
}

function Package() {
  const t = useTranslations('Admin.dashboard.package');
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['limits', tenantId], queryFn: () => getLimits(tenantId), staleTime: 60_000 });
  const rows = (['subscribers', 'servers', 'cardsPerMonth'] as const).filter((k) => q.data && q.data.limits[k] !== null);
  if (!q.data || rows.length === 0) return null; // no package limits set: nothing to show
  return (
    <section aria-labelledby="pk">
      <h2 id="pk" className="mb-2 text-lg font-semibold">{t('title')}</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {rows.map((k) => {
          const used = q.data.usage[k];
          const max = q.data.limits[k] as number;
          const pct = max === 0 ? 100 : Math.min(100, Math.round((used / max) * 100));
          return (
            <Card key={k}>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(k)}</p>
              <p className="mt-1 text-2xl font-semibold" dir="ltr">{used} / {max}</p>
              <div role="progressbar" aria-valuenow={used} aria-valuemin={0} aria-valuemax={max} aria-label={t(k)} className="mt-2 h-2 rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div className={`h-2 rounded-full ${pct >= 90 ? 'bg-red-600' : 'bg-emerald-600'}`} style={{ width: `${pct}%` }} />
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

function Summary() {
  const t = useTranslations('Admin.dashboard');
  const ts = useTranslations('Admin.voucherStatus');
  const locale = useLocale();
  const { tenantId, user } = useScope();
  const q = useQuery({ queryKey: ['summary', tenantId], queryFn: () => getSummary(tenantId), refetchInterval: 60_000 });
  if (q.isPending) return <LoadingBlock rows={4} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const s = q.data;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Tile label={t('todayRevenue')} value={formatMoney(s.today.revenue, locale)} />
        <Tile label={t('todaySales')} value={s.today.count} />
        <Tile label={t('online')} value={s.sessionsOnline} href="/sessions" />
        {user.role === 'SUPER_ADMIN' && <Tile label={t('awaitingReview')} value={s.receiptsAwaitingReview} href="/payments" />}
      </div>
      <PaymentDue />
      <Package />
      <section aria-labelledby="vs">
        <h2 id="vs" className="mb-2 text-lg font-semibold">
          {t('vouchers')}
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {VOUCHER_STATUSES.map((st) => (
            <Tile key={st} label={ts(st)} value={s.vouchersByStatus[st] ?? 0} />
          ))}
        </div>
      </section>
    </>
  );
}

export function DashboardScreen() {
  const t = useTranslations('Admin.dashboard');
  return (
    <>
      <PageHeader title={t('title')} />
      <NeedsTenant>
        <Summary />
      </NeedsTenant>
    </>
  );
}
