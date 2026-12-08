import { Suspense } from 'react';
import { PlansSkeleton, PlansView } from '@/components/portal/plans-view';
import { setRequestLocale } from 'next-intl/server';

export default function PortalPage({ params }: PageProps<'/[locale]/portal/[tenant]'>) {
  return (
    <Suspense fallback={<PlansSkeleton />}>
      <Plans params={params} />
    </Suspense>
  );
}

async function Plans({ params }: { params: PageProps<'/[locale]/portal/[tenant]'>['params'] }) {
  const { locale, tenant } = await params;
  setRequestLocale(locale);
  return <PlansView locale={locale} tenant={tenant} />;
}
