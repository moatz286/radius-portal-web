import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { VouchersScreen } from '@/components/admin/vouchers';

export default function Page({ params }: PageProps<'/[locale]/vouchers'>) {
  setRequestLocale(use(params).locale);
  return <VouchersScreen />;
}
