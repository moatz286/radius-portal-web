import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { PrintersScreen } from '@/components/pos/printers';

export default function Page({ params }: PageProps<'/[locale]/pos/printers'>) {
  setRequestLocale(use(params).locale);
  return <PrintersScreen />;
}
