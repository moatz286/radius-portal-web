import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PayView } from '@/components/portal/pay-view';

// A payment page holds a voucher: it must not be listed anywhere.
export const metadata: Metadata = { robots: { index: false, follow: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function PayPage({ params }: PageProps<'/[locale]/portal/[tenant]/pay/[id]'>) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-64 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />}>
      <Pay params={params} />
    </Suspense>
  );
}

async function Pay({ params }: { params: PageProps<'/[locale]/portal/[tenant]/pay/[id]'>['params'] }) {
  const { locale, tenant, id } = await params;
  setRequestLocale(locale);
  if (!UUID.test(id)) notFound();
  return <PayView tenant={tenant} id={id} />;
}
