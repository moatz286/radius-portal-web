import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { PaymentsScreen } from '@/components/admin/payments';

export default function Page({ params }: PageProps<'/[locale]/payments'>) {
  setRequestLocale(use(params).locale);
  return <PaymentsScreen />;
}
