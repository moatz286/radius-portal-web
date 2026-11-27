'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { getSummary } from '@/lib/admin-api';
import { VOUCHER_STATUSES } from '@/lib/admin-types';
import { formatMoney } from '@/lib/format';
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

function Summary() {
  const t = useTranslations('Admin.dashboard');
  const ts = useTranslations('Admin.voucherStatus');
  const locale = useLocale();
  const { tenantId } = useScope();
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
        <Tile label={t('awaitingReview')} value={s.receiptsAwaitingReview} href="/payments" />
      </div>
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
