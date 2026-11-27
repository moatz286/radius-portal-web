import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { SellScreen } from '@/components/pos/sell';

export default function Page({ params }: PageProps<'/[locale]/pos/sell'>) {
  setRequestLocale(use(params).locale);
  return <SellScreen />;
}
