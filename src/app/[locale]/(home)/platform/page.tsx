import { getTranslations, setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { Link } from '@/i18n/navigation';
import { HomeHeader } from '@/components/portal/home-header';
import { formatAmount } from '@/lib/format';
import { PLATFORM_TIERS } from '@/lib/platform-tiers';

const FEATURES = ['subscribers', 'plans', 'cards', 'distributors', 'reminders', 'reports', 'devices', 'roles'] as const;

/** The page that sells the platform itself to internet providers. */
export default function PlatformPage({ params }: PageProps<'/[locale]/platform'>) {
  const { locale } = use(params);
  setRequestLocale(locale);
  return <Platform locale={locale} />;
}

async function Platform({ locale }: { locale: string }) {
  const t = await getTranslations('Portal.platform');
  return (
    <>
      <HomeHeader logo name={t('brand')} sections={[{ href: '#features', label: t('featuresTitle') }, { href: '#pricing', label: t('pricingTitle') }]} signInLabel={t('signIn')} />
      <main className="flex flex-1 flex-col">
        <section id="home" className="scroll-mt-16 bg-emerald-50 px-4 py-14 text-center dark:bg-emerald-950/40 sm:py-20">
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-4">
            <h1 className="text-3xl font-bold sm:text-4xl">{t('headline')}</h1>
            <p className="text-lg text-zinc-700 dark:text-zinc-300">{t('tagline')}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              <Link href="/platform/register" className="rounded-xl bg-emerald-600 px-6 py-3 font-semibold text-white hover:bg-emerald-700">{t('subscribeNow')}</Link>
              <Link href="/login" className="rounded-xl border border-zinc-300 bg-white px-6 py-3 font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800">{t('signIn')}</Link>
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto w-full max-w-5xl scroll-mt-16 px-4 py-12">
          <h2 className="text-center text-2xl font-semibold">{t('featuresTitle')}</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((k) => (
              <li key={k} className="rounded-2xl border border-zinc-200 shadow-soft p-5 dark:border-zinc-800">
                <h3 className="font-semibold">{t(`features.${k}.title`)}</h3>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{t(`features.${k}.body`)}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="pricing" className="mx-auto w-full max-w-5xl scroll-mt-16 px-4 pb-16">
          <h2 className="text-center text-2xl font-semibold">{t('pricingTitle')}</h2>
          <p className="mb-6 mt-1 text-center text-sm text-zinc-600 dark:text-zinc-400">{t('pricingSubtitle')}</p>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[...PLATFORM_TIERS].sort((a, b) => a.price - b.price).map((tier) => (
              <li key={tier.code} className="flex flex-col rounded-2xl border border-zinc-200 shadow-soft p-5 dark:border-zinc-800">
                <h3 className="text-center text-lg font-semibold">{t(`tiers.${tier.code}.name`)}</h3>
                <p className="mt-3 text-center text-2xl font-bold text-emerald-700 dark:text-emerald-400" dir="ltr">{formatAmount(String(tier.price), locale)} SDG</p>
                <p className="text-center text-xs text-zinc-600 dark:text-zinc-400">{t('perMonth')}</p>
                <ul className="mt-4 flex flex-col gap-1 text-sm">
                  <li className="flex gap-2"><span aria-hidden className="text-emerald-600">✓</span>{t('tierSubscribers', { count: formatAmount(String(tier.subscribers), locale) })}</li>
                  <li className="flex gap-2"><span aria-hidden className="text-emerald-600">✓</span>{t('tierServers', { count: tier.servers })}</li>
                  <li className="flex gap-2"><span aria-hidden className="text-emerald-600">✓</span>{t('tierCards', { count: formatAmount(String(tier.cards), locale) })}</li>
                </ul>
                <p className="mt-3 rounded-lg bg-amber-100 px-3 py-2 text-sm font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                  🎁 {t('tierGift', { subs: formatAmount(String(tier.giftSubscribers), locale), cards: formatAmount(String(tier.giftCards), locale) })}
                </p>
                <Link href={{ pathname: '/platform/register', query: { tier: tier.code } }} className="mt-4 rounded-xl bg-emerald-600 px-4 py-3 text-center font-semibold text-white hover:bg-emerald-700">{t('subscribeNow')}</Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <footer className="border-t border-zinc-200 px-4 py-6 text-center text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">{t('footer', { name: t('brand') })}</footer>
    </>
  );
}
