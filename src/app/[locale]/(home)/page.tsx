import { getTranslations, setRequestLocale } from 'next-intl/server';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Link, redirect } from '@/i18n/navigation';
import { PlansSkeleton, PlansView } from '@/components/portal/plans-view';

/**
 * The public front page: the plans a customer can choose before they subscribe. It shows the provider named by
 * PORTAL_HOME_TENANT (a provider's slug); without it the page sends people to the staff sign-in, as before.
 */
export default function HomePage({ params }: PageProps<'/[locale]'>) {
  return (
    <Suspense fallback={<PlansSkeleton />}>
      <Home params={params} />
    </Suspense>
  );
}

async function Home({ params }: { params: PageProps<'/[locale]'>['params'] }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await connection(); // read at request time, so the provider can change without a rebuild
  const tenant = process.env.PORTAL_HOME_TENANT?.trim();
  if (!tenant) redirect({ href: '/login', locale });
  const t = await getTranslations('Portal.home');
  return (
    <>
      <PlansView locale={locale} tenant={tenant!} />
      <p className="mt-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
        <Link href="/login" className="underline">{t('staffSignIn')}</Link>
      </p>
    </>
  );
}
