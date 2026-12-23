'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { listOfferedTiers } from '@/lib/api-client';
import { formatAmount } from '@/lib/format';
import { tierName } from '@/lib/platform-tiers';
import { errorKey } from './errors';

export const useOfferedTiers = () => useQuery({ queryKey: ['offered-tiers'], queryFn: listOfferedTiers, staleTime: 5 * 60_000 });

/** The packages on offer, cheapest first, as the platform owner set them. */
export function PlatformPricing() {
  const t = useTranslations('Portal.platform');
  const e = useTranslations('Portal');
  const locale = useLocale();
  const q = useOfferedTiers();
  if (q.error) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 text-center text-sm">
        <p>{e(errorKey(q.error, 'load'))}</p>
        <button type="button" onClick={() => void q.refetch()} className="rounded-xl border border-zinc-300 px-4 py-2 font-semibold dark:border-zinc-700">{e('errors.retry')}</button>
      </div>
    );
  }
  if (!q.data) return <div aria-busy="true" className="h-64 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />;
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {q.data.map((tier) => (
        <li key={tier.code} className="flex flex-col rounded-2xl border border-zinc-200 shadow-soft p-5 dark:border-zinc-800">
          <h3 className="text-center text-lg font-semibold">{tierName(tier, locale)}</h3>
          <p className="mt-3 text-center text-2xl font-bold text-emerald-700 dark:text-emerald-400" dir="ltr">{formatAmount(tier.price, locale)} SDG</p>
          <p className="text-center text-xs text-zinc-600 dark:text-zinc-400">{t('perMonth')}</p>
          <ul className="mt-4 flex flex-col gap-1 text-sm">
            <li className="flex gap-2"><span aria-hidden className="text-emerald-600">✓</span>{t('tierSubscribers', { count: formatAmount(String(tier.subscribers), locale) })}</li>
            <li className="flex gap-2"><span aria-hidden className="text-emerald-600">✓</span>{t('tierServers', { count: tier.servers })}</li>
            <li className="flex gap-2"><span aria-hidden className="text-emerald-600">✓</span>{t('tierCards', { count: formatAmount(String(tier.cards), locale) })}</li>
          </ul>
          {(tier.giftSubscribers > 0 || tier.giftCards > 0) && (
            <p className="mt-3 rounded-lg bg-amber-100 px-3 py-2 text-sm font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100">
              🎁 {t('tierGift', { subs: formatAmount(String(tier.giftSubscribers), locale), cards: formatAmount(String(tier.giftCards), locale) })}
            </p>
          )}
          <Link href={{ pathname: '/platform/register', query: { tier: tier.code } }} className="mt-4 rounded-xl bg-emerald-600 px-4 py-3 text-center font-semibold text-white hover:bg-emerald-700">{t('subscribeNow')}</Link>
        </li>
      ))}
    </ul>
  );
}

/** What the chosen package costs and gives, above the sign-up form. Nothing for a code that is not on offer. */
export function ChosenTier({ code }: { code: string }) {
  const t = useTranslations('Portal.platform');
  const locale = useLocale();
  const chosen = useOfferedTiers().data?.find((x) => x.code === code);
  if (!chosen) return null;
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center dark:border-emerald-900 dark:bg-emerald-950/40">
      <p>
        {t.rich('form.summary', {
          plan: tierName(chosen, locale),
          price: formatAmount(chosen.price, locale),
          subs: formatAmount(String(chosen.subscribers + chosen.giftSubscribers), locale),
          cards: formatAmount(String(chosen.cards + chosen.giftCards), locale),
          b: (c) => <strong>{c}</strong>,
        })}
      </p>
      <Link href="/platform#pricing" className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">{t('form.change')}</Link>
    </div>
  );
}
