import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { HomeHeader } from '@/components/portal/home-header';
import { Link } from '@/i18n/navigation';
import { SignupForm } from '@/components/portal/signup-form';
import { formatAmount } from '@/lib/format';
import { PLATFORM_TIERS } from '@/lib/platform-tiers';

export default function RegisterPage({ params, searchParams }: PageProps<'/[locale]/platform/register'>) {
  return (
    <Suspense>
      <Register params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Register({ params, searchParams }: Pick<PageProps<'/[locale]/platform/register'>, 'params' | 'searchParams'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const q = await searchParams;
  const asked = Array.isArray(q.tier) ? q.tier[0] : q.tier;
  const chosen = PLATFORM_TIERS.find((x) => x.code === asked);
  const tier = chosen?.code;
  const t = await getTranslations('Portal.platform');
  return (
    <>
      <HomeHeader logo name={t('brand')} sections={[]} signInLabel={t('signIn')} homeHref="/platform" />
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 px-4 py-10">
        <h1 className="text-2xl font-semibold">{t('form.title')}</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('form.subtitle')}</p>
        {chosen && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center dark:border-emerald-900 dark:bg-emerald-950/40">
            <p>
              {t.rich('form.summary', {
                plan: t(`tiers.${chosen.code}.name`),
                price: formatAmount(String(chosen.price), locale),
                subs: formatAmount(String(chosen.subscribers + chosen.giftSubscribers), locale),
                cards: formatAmount(String(chosen.cards + chosen.giftCards), locale),
                b: (c) => <strong>{c}</strong>,
              })}
            </p>
            <Link href="/platform#pricing" className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">{t('form.change')}</Link>
          </div>
        )}
        <SignupForm tier={tier} />
      </main>
    </>
  );
}
