import { getTranslations, setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { Link } from '@/i18n/navigation';
import { HomeHeader } from '@/components/portal/home-header';
import { PlatformPricing } from '@/components/portal/platform-pricing';

const FEATURES = ['subscribers', 'plans', 'cards', 'distributors', 'reminders', 'reports', 'devices', 'roles'] as const;

/** The page that sells the platform itself to internet providers. */
export default function PlatformPage({ params }: PageProps<'/[locale]/platform'>) {
  const { locale } = use(params);
  setRequestLocale(locale);
  return <Platform />;
}

async function Platform() {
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
          <PlatformPricing />
        </section>
      </main>
      <footer className="border-t border-zinc-200 px-4 py-6 text-center text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">{t('footer', { name: t('brand') })}</footer>
    </>
  );
}
