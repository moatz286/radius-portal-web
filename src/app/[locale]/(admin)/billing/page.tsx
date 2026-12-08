import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { BillingScreen } from '@/components/admin/billing';

export default function Page({ params }: PageProps<'/[locale]/billing'>) {
  setRequestLocale(use(params).locale);
  return <BillingScreen />;
}
