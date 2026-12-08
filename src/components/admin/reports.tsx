'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { getDistributorsReport, getSales, getTopUsage, getUsage } from '@/lib/admin-api';
import { downloadText, toCsv } from '@/lib/csv';
import { describeBytes, formatAmount, formatMoney, formatSeconds } from '@/lib/format';
import { addDays, formatDay, khartoumDay } from '@/lib/khartoum';
import { EmptyState, ErrorState, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { Link } from '@/i18n/navigation';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

function Bars({ values, label }: { values: { day: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...values.map((v) => v.value));
  const locale = useLocale();
  return (
    <div role="img" aria-label={label} dir="ltr" className="flex h-32 items-end gap-0.5">
      {values.map((v) => (
        <div key={v.day} title={`${formatDay(v.day, locale)}: ${formatAmount(String(v.value), locale)}`} className="flex-1 rounded-t bg-emerald-500" style={{ height: `${Math.max(2, (v.value / max) * 100)}%` }} />
      ))}
    </div>
  );
}

function Reports() {
  const t = useTranslations('Admin.reports');
  const u = useTranslations('Admin.units');
  const locale = useLocale();
  const { tenantId } = useScope();
  const today = khartoumDay();
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);
  const rangeOk = /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to && Date.parse(to) - Date.parse(from) < 366 * 86_400_000;
  const sales = useQuery({ queryKey: ['sales', tenantId, from, to], queryFn: () => getSales({ tenantId, from, to }), enabled: rangeOk });
  const usage = useQuery({ queryKey: ['usage', tenantId, from, to], queryFn: () => getUsage({ tenantId, from, to }), enabled: rangeOk });
  const [sort, setSort] = useState<'bytes' | 'seconds'>('bytes');
  const top = useQuery({ queryKey: ['top-usage', tenantId, from, to, sort], queryFn: () => getTopUsage({ tenantId, from, to, sort, limit: 20 }), enabled: rangeOk });
  const dist = useQuery({ queryKey: ['distributors-report', tenantId, from, to], queryFn: () => getDistributorsReport({ tenantId, from, to }), enabled: rangeOk });
  const bytes = (n: number) => { const b = describeBytes(n); return u(b.unit, { value: b.value }); };

  return (
    <>
      <PageHeader title={t('title')} />
      <Card className="grid grid-cols-2 gap-3">
        <TextField label={t('from')} type="date" ltr max={to} value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField label={t('to')} type="date" ltr min={from} max={today} value={to} onChange={(e) => setTo(e.target.value)} />
        {!rangeOk && <p role="alert" className="col-span-2 text-sm font-medium text-red-700 dark:text-red-400">{t('badRange')}</p>}
      </Card>

      <section aria-labelledby="sales-h" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="sales-h" className="text-lg font-semibold">{t('sales')}</h2>
          {sales.data && sales.data.days.length > 0 && (
            <Button variant="secondary" onClick={() => downloadText(`sales-${from}-${to}.csv`, toCsv([[t('day'), t('count'), t('revenue')], ...sales.data.days.map((d) => [d.day, String(d.count), d.revenue])]))}>
              {t('export')}
            </Button>
          )}
        </div>
        {sales.isPending && rangeOk && <LoadingBlock rows={2} />}
        {sales.error && <ErrorState error={sales.error} onRetry={() => void sales.refetch()} />}
        {sales.data && (sales.data.days.length === 0 ? <EmptyState title={t('noSales')} /> : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Card><p className="text-sm text-zinc-600 dark:text-zinc-400">{t('total')}</p><p className="text-2xl font-semibold">{formatMoney(sales.data.total, locale)}</p></Card>
              <Card><p className="text-sm text-zinc-600 dark:text-zinc-400">{t('count')}</p><p className="text-2xl font-semibold">{sales.data.count}</p></Card>
            </div>
            <Bars label={t('chart')} values={sales.data.days.map((d) => ({ day: d.day, value: Number(d.revenue) }))} />
            <div className="overflow-x-auto"><table className="w-full text-sm [&_td]:whitespace-nowrap [&_td]:px-2 [&_th]:whitespace-nowrap [&_th]:px-2">
              <thead><tr className="text-start text-zinc-600 dark:text-zinc-400"><th className="py-1 text-start font-medium">{t('day')}</th><th className="text-start font-medium">{t('count')}</th><th className="text-start font-medium">{t('revenue')}</th></tr></thead>
              <tbody>
                {sales.data.days.map((d) => (
                  <tr key={d.day} className="border-t border-zinc-200 dark:border-zinc-800"><td className="py-1.5">{formatDay(d.day, locale)}</td><td>{d.count}</td><td>{formatMoney(d.revenue, locale)}</td></tr>
                ))}
              </tbody>
            </table></div>
          </>
        ))}
      </section>

      <section aria-labelledby="dist-h" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="dist-h" className="text-lg font-semibold">{t('distributors')}</h2>
          {dist.data && dist.data.items.length > 0 && (
            <Button variant="secondary" onClick={() => downloadText(`distributors-${from}-${to}.csv`, toCsv([[t('distributor'), t('count'), t('netRetail'), t('netCost'), t('margin'), t('topUps'), t('balance')], ...dist.data.items.map((i) => [i.name, String(i.sales), i.netRetail, i.netCost, i.margin, i.topUps, i.balance])]))}>
              {t('export')}
            </Button>
          )}
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('distributorsHint')}</p>
        {dist.isPending && rangeOk && <LoadingBlock rows={2} />}
        {dist.error && <ErrorState error={dist.error} onRetry={() => void dist.refetch()} />}
        {dist.data && (dist.data.items.length === 0 ? <EmptyState title={t('noDistributors')} /> : (
          <div className="overflow-x-auto"><table className="w-full text-sm [&_td]:whitespace-nowrap [&_td]:px-2 [&_th]:whitespace-nowrap [&_th]:px-2">
            <thead><tr><th className="py-1 text-start font-medium">{t('distributor')}</th><th className="text-start font-medium">{t('count')}</th><th className="text-start font-medium">{t('netRetail')}</th><th className="text-start font-medium">{t('netCost')}</th><th className="text-start font-medium">{t('margin')}</th><th className="text-start font-medium">{t('topUps')}</th><th className="text-start font-medium">{t('balance')}</th></tr></thead>
            <tbody>
              {dist.data.items.map((i) => (
                <tr key={i.resellerId} className="border-t border-zinc-200 dark:border-zinc-800"><td className="py-1.5">{i.name}</td><td>{i.sales}</td><td>{formatMoney(i.netRetail, locale)}</td><td>{formatMoney(i.netCost, locale)}</td><td className="font-semibold">{formatMoney(i.margin, locale)}</td><td>{formatMoney(i.topUps, locale)}</td><td>{formatMoney(i.balance, locale)}</td></tr>
              ))}
              <tr className="border-t-2 border-zinc-300 font-semibold dark:border-zinc-700"><td className="py-1.5">{t('totalRow')}</td><td>{dist.data.totals.sales}</td><td>{formatMoney(dist.data.totals.netRetail, locale)}</td><td>{formatMoney(dist.data.totals.netCost, locale)}</td><td>{formatMoney(dist.data.totals.margin, locale)}</td><td>{formatMoney(dist.data.totals.topUps, locale)}</td><td>{formatMoney(dist.data.totals.balance, locale)}</td></tr>
            </tbody>
          </table></div>
        ))}
      </section>

      <section aria-labelledby="usage-h" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="usage-h" className="text-lg font-semibold">{t('usage')}</h2>
          {usage.data && usage.data.days.length > 0 && (
            <Button variant="secondary" onClick={() => downloadText(`usage-${from}-${to}.csv`, toCsv([[t('day'), t('sessions'), t('hours'), t('download'), t('upload')], ...usage.data.days.map((d) => [d.day, String(d.sessions), formatSeconds(d.seconds), bytes(d.outputOctets), bytes(d.inputOctets)])]))}>
              {t('export')}
            </Button>
          )}
        </div>
        {usage.isPending && rangeOk && <LoadingBlock rows={2} />}
        {usage.error && <ErrorState error={usage.error} onRetry={() => void usage.refetch()} />}
        {usage.data && (usage.data.days.length === 0 ? <EmptyState title={t('noUsage')} /> : (
          <div className="overflow-x-auto"><table className="w-full text-sm [&_td]:whitespace-nowrap [&_td]:px-2 [&_th]:whitespace-nowrap [&_th]:px-2">
            <thead><tr><th className="py-1 text-start font-medium">{t('day')}</th><th className="text-start font-medium">{t('sessions')}</th><th className="text-start font-medium">{t('hours')}</th><th className="text-start font-medium">{t('download')}</th><th className="text-start font-medium">{t('upload')}</th></tr></thead>
            <tbody>
              {usage.data.days.map((d) => (
                <tr key={d.day} className="border-t border-zinc-200 dark:border-zinc-800"><td className="py-1.5">{formatDay(d.day, locale)}</td><td>{d.sessions}</td><td dir="ltr" className="text-start">{formatSeconds(d.seconds)}</td><td><bdi dir="ltr">{bytes(d.outputOctets)}</bdi></td><td><bdi dir="ltr">{bytes(d.inputOctets)}</bdi></td></tr>
              ))}
            </tbody>
          </table></div>
        ))}
      </section>

      <section aria-labelledby="top-h" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="top-h" className="text-lg font-semibold">{t('top')}</h2>
          <SelectField label={t('topSort')} value={sort} onChange={(e) => setSort(e.target.value as 'bytes' | 'seconds')}>
            <option value="bytes">{t('topByData')}</option>
            <option value="seconds">{t('topByTime')}</option>
          </SelectField>
        </div>
        {top.isPending && rangeOk && <LoadingBlock rows={2} />}
        {top.error && <ErrorState error={top.error} onRetry={() => void top.refetch()} />}
        {top.data && (top.data.items.length === 0 ? <EmptyState title={t('noTop')} /> : (
          <div className="overflow-x-auto"><table className="w-full text-sm [&_td]:whitespace-nowrap [&_td]:px-2 [&_th]:whitespace-nowrap [&_th]:px-2">
            <thead><tr><th className="py-1 text-start font-medium">#</th><th className="text-start font-medium">{t('customer')}</th><th className="text-start font-medium">{t('hours')}</th><th className="text-start font-medium">{t('download')}</th><th className="text-start font-medium">{t('upload')}</th></tr></thead>
            <tbody>
              {top.data.items.map((r) => (
                <tr key={r.subscriberId} className="border-t border-zinc-200 dark:border-zinc-800">
                  <td className="py-1.5">{r.rank}</td>
                  <td><Link href={`/subscribers/${r.subscriberId}`} className="underline">{r.fullName}</Link> <bdi dir="ltr" className="font-mono text-zinc-500">{r.username}</bdi></td>
                  <td dir="ltr" className="text-start">{formatSeconds(r.seconds)}</td><td><bdi dir="ltr">{bytes(r.outputOctets)}</bdi></td><td><bdi dir="ltr">{bytes(r.inputOctets)}</bdi></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ))}
      </section>
    </>
  );
}

export function ReportsScreen() {
  return (
    <NeedsTenant>
      <Reports />
    </NeedsTenant>
  );
}
