import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { ProviderInvoicesScreen } from '@/components/admin/billing';

export default function Page({ params }: PageProps<'/[locale]/provider-invoices'>) {
  setRequestLocale(use(params).locale);
  return <ProviderInvoicesScreen />;
}
