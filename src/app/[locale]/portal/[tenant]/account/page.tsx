import { Suspense } from 'react';
import { setRequestLocale } from 'next-intl/server';
import { CustomerAccountView } from '@/components/portal/customer-account';
import { PlansSkeleton } from '@/components/portal/plans-view';

export default function AccountPage({ params }: PageProps<'/[locale]/portal/[tenant]/account'>) {
  return (
    <Suspense fallback={<PlansSkeleton />}>
      <Account params={params} />
    </Suspense>
  );
}

async function Account({ params }: { params: PageProps<'/[locale]/portal/[tenant]/account'>['params'] }) {
  setRequestLocale((await params).locale);
  return <CustomerAccountView />;
}
