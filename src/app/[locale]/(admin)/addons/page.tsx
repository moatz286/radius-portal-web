import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { AddOnsScreen } from '@/components/admin/addons';

export default function Page({ params }: PageProps<'/[locale]/addons'>) {
  setRequestLocale(use(params).locale);
  return <AddOnsScreen />;
}
