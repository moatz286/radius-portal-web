import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { ShiftsAdminScreen } from '@/components/pos/shift';

export default function Page({ params }: PageProps<'/[locale]/shifts'>) {
  setRequestLocale(use(params).locale);
  return <ShiftsAdminScreen />;
}
