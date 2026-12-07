import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { ImportScreen } from '@/components/admin/subscriber-import';

export default function Page({ params }: PageProps<'/[locale]/subscribers/import'>) {
  setRequestLocale(use(params).locale);
  return <ImportScreen />;
}
