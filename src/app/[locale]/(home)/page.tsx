import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Link } from '@/i18n/navigation';
import { HomeHeader } from '@/components/portal/home-header';
import { PlanPicker } from '@/components/portal/plan-picker';
import { PlansSkeleton } from '@/components/portal/plans-view';
import { ApiError, getPortalInfo } from '@/lib/api-client';
import PlatformPage from './platform/page';

/**
 * The public front page: a short introduction, how buying works, and the plans a customer can choose before
 * they subscribe. It shows the provider named by PORTAL_HOME_TENANT (a provider's slug); without it the page
 * is the platform's own: what it offers providers, its prices, sign-up and sign-in.
 */
export default function HomePage({ params }: PageProps<'/[locale]'>) {
  return (
    <Suspense fallback={<div className="mx-auto w-full max-w-5xl p-4"><PlansSkeleton /></div>}>
      <Home params={params} />
    </Suspense>
  );
}

async function Home({ params }: { params: PageProps<'/[locale]'>['params'] }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await connection(); // read at request time, so the provider can change without a rebuild
  const tenant = process.env.PORTAL_HOME_TENANT?.trim();
  if (!tenant) return <PlatformPage {...({ params } as PageProps<'/[locale]/platform'>)} />;
  const t = await getTranslations('Portal.home');
  let info;
  try {
    info = await getPortalInfo(tenant!);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e; // the error boundary offers a retry
  }
  const steps = ['one', 'two', 'three'] as const;
  return (
    <>
      <HomeHeader name={info.name} />
      <main className="flex flex-1 flex-col">
        <section id="home" className="scroll-mt-16 bg-emerald-50 px-4 py-14 text-center dark:bg-emerald-950/40 sm:py-20">
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-4">
            <h1 className="text-3xl font-bold sm:text-4xl">{info.name}</h1>
            <p className="text-lg text-zinc-700 dark:text-zinc-300">{t('tagline')}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              <a href="#plans" className="rounded-xl bg-emerald-600 px-6 py-3 font-semibold text-white hover:bg-emerald-700">{t('subscribeNow')}</a>
              <a href="#voucher" className="rounded-xl border border-zinc-300 bg-white px-6 py-3 font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800">{t('haveVoucher')}</a>
              <Link href="/login" className="rounded-xl border border-zinc-300 bg-white px-6 py-3 font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800">{t('staffSignIn')}</Link>
            </div>
          </div>
        </section>

        <section id="how" className="mx-auto w-full max-w-5xl scroll-mt-16 px-4 py-12">
          <h2 className="text-center text-2xl font-semibold">{t('howTitle')}</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-3">
            {steps.map((k, i) => (
              <li key={k} className="rounded-2xl border border-zinc-200 shadow-soft p-5 dark:border-zinc-800">
                <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 font-semibold text-white">{i + 1}</span>
                <h3 className="mt-3 font-semibold">{t(`steps.${k}.title`)}</h3>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{t(`steps.${k}.body`)}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="voucher" className="mx-auto w-full max-w-5xl scroll-mt-16 px-4 pb-12">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center dark:border-emerald-900 dark:bg-emerald-950/40">
            <h2 className="text-xl font-semibold">{t('voucherTitle')}</h2>
            <p className="mx-auto mt-2 max-w-2xl text-zinc-700 dark:text-zinc-300">{t('voucherBody')}</p>
          </div>
        </section>

        <section id="plans" className="mx-auto w-full max-w-5xl scroll-mt-16 px-4 pb-16">
          <h2 className="text-center text-2xl font-semibold">{t('plansTitle')}</h2>
          <p className="mb-6 mt-1 text-center text-sm text-zinc-600 dark:text-zinc-400">{t('plansSubtitle')}</p>
          <PlanPicker tenant={tenant!} info={info} grid />
        </section>
      </main>
      <footer className="border-t border-zinc-200 px-4 py-6 text-center text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
        <p>{t('footer', { name: info.name })}</p>
        {info.payTo && <p className="mt-1">{t('payTo')}: <bdi dir="ltr" className="font-mono">{info.payTo.account}</bdi></p>}
      </footer>
    </>
  );
}
