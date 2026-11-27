import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { DevicesScreen } from '@/components/admin/devices';

export default function Page({ params }: PageProps<'/[locale]/nas'>) {
  setRequestLocale(use(params).locale);
  return <DevicesScreen />;
}
