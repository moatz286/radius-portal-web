import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { HomeHeader } from '@/components/portal/home-header';
import { SignupForm } from '@/components/portal/signup-form';
import { ChosenTier } from '@/components/portal/platform-pricing';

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
  const tier = asked && /^[A-Z0-9_]{2,40}$/.test(asked) ? asked : undefined;
  const t = await getTranslations('Portal.platform');
  return (
    <>
      <HomeHeader logo name={t('brand')} sections={[]} signInLabel={t('signIn')} homeHref="/platform" />
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 px-4 py-10">
        <h1 className="text-2xl font-semibold">{t('form.title')}</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('form.subtitle')}</p>
        {tier && <ChosenTier code={tier} />}
        <SignupForm tier={tier} />
      </main>
    </>
  );
}
