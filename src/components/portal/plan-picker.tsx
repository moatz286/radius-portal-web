'use client';

import { useMutation } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { startPurchase } from '@/lib/api-client';
import { describeData, describeDuration, describeSpeed, formatAmount, isolateLtr } from '@/lib/format';
import { hotspotQuery } from '@/lib/hotspot';
import type { PortalInfo, PortalPlan } from '@/lib/portal-types';
import { errorKey } from './errors';
import { useHotspot } from './use-hotspot';

export function PlanPicker({ tenant, info, grid = false }: { tenant: string; info: PortalInfo; grid?: boolean }) {
  const t = useTranslations('Portal');
  const locale = useLocale();
  const router = useRouter();
  const hotspot = useHotspot();
  const [choosing, setChoosing] = useState<string | null>(null);

  const buy = useMutation({
    mutationFn: (planId: string) => startPurchase(tenant, { planId, mac: hotspot.mac, ip: hotspot.ip, nasId: hotspot.nas }),
    onSuccess: (ref) => router.push(`/portal/${tenant}/pay/${ref.id}${hotspotQuery(hotspot)}`),
  });

  const units = (key: string, values: Record<string, string | number>) => t(`units.${key}`, values);

  function lines(plan: PortalPlan): string[] {
    const speed = describeSpeed(plan.downKbps);
    const out = [t('spec.speed', { speed: units(speed.unit, { value: speed.value }) })];
    if (plan.dataMiB === null) out.push(t('plans.unlimitedData'));
    else {
      const d = describeData(plan.dataMiB);
      out.push(t('spec.data', { size: units(d.unit, { value: d.value }) }));
    }
    if (plan.uptimeSeconds !== null) {
      const q = describeDuration(plan.uptimeSeconds);
      out.push(t('spec.time', { duration: units(q.unit, { count: q.count }) }));
    }
    const v = describeDuration(plan.validitySeconds);
    out.push(t('plans.validFor', { duration: units(v.unit, { count: v.count }) }));
    if (plan.simultaneousUse > 1) out.push(t('plans.devices', { count: plan.simultaneousUse }));
    return out;
  }

  if (!info.acceptingPayments) {
    return <p role="status" className="rounded-xl bg-amber-50 p-4 text-amber-900 dark:bg-amber-950 dark:text-amber-100">{t('plans.notAccepting')}</p>;
  }
  if (info.plans.length === 0) return <p className="text-zinc-600 dark:text-zinc-400">{t('plans.empty')}</p>;

  return (
    <div className="flex flex-col gap-4">
      {buy.isError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
          {t(errorKey(buy.error, 'purchase'))}
        </p>
      )}
      <ul className={grid ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'flex flex-col gap-4'}>
        {info.plans.map((plan) => {
          const price = `${formatAmount(plan.price, locale)} ${info.currency}`;
          const busy = buy.isPending && choosing === plan.id;
          return (
            <li key={plan.id} className="rounded-2xl border border-zinc-200 shadow-soft p-5 dark:border-zinc-800">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-semibold">{plan.name}</h2>
                <span className="font-semibold" dir="ltr">{price}</span>
              </div>
              <ul className="mt-3 flex flex-col gap-1 text-sm text-zinc-700 dark:text-zinc-300">
                {lines(plan).map((l) => (
                  <li key={l} className="flex gap-2">
                    <span aria-hidden className="text-emerald-600">✓</span>
                    <span>{l}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={buy.isPending}
                onClick={() => { setChoosing(plan.id); buy.mutate(plan.id); }}
                className="mt-4 w-full rounded-xl bg-emerald-600 px-4 py-3.5 text-base font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {busy ? t('plans.buying') : t('plans.buy', { price: isolateLtr(price) })}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
