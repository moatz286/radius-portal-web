import { setRequestLocale, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PlanPicker } from '@/components/portal/plan-picker';
import { ApiError, getPortalInfo } from '@/lib/api-client';

type Params = PageProps<'/[locale]/portal/[tenant]'>['params'];

export default function PortalPage({ params }: PageProps<'/[locale]/portal/[tenant]'>) {
  return (
    <Suspense fallback={<PlansSkeleton />}>
      <Plans params={params} />
    </Suspense>
  );
}

async function Plans({ params }: { params: Params }) {
  const { locale, tenant } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Portal.plans');
  let info;
  try {
    info = await getPortalInfo(tenant);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e; // the error boundary offers a retry
  }
  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold">{info.name}</h1>
        <p className="mt-1 text-lg">{t('title')}</p>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{t('subtitle')}</p>
      </div>
      <PlanPicker tenant={tenant} info={info} />
    </>
  );
}

/** Shapes only, no words: the language is not known yet at this point. */
function PlansSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <div className="h-8 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      {[0, 1].map((i) => (
        <div key={i} className="h-44 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
      ))}
    </div>
  );
}
