import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { OutletsScreen } from '@/components/admin/outlets';

export default function Page({ params }: PageProps<'/[locale]/outlets'>) {
  setRequestLocale(use(params).locale);
  return <OutletsScreen />;
}
