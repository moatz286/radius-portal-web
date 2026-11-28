import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { ShiftScreen } from '@/components/pos/shift';

export default function Page({ params }: PageProps<'/[locale]/pos/history'>) {
  setRequestLocale(use(params).locale);
  return <ShiftScreen />;
}
