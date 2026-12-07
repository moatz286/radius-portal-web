import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { SubscribersScreen } from '@/components/admin/subscribers';

export default function Page({ params }: PageProps<'/[locale]/subscribers'>) {
  setRequestLocale(use(params).locale);
  return <SubscribersScreen />;
}
