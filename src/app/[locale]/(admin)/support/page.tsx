import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { SupportScreen } from '@/components/admin/support';

export default function Page({ params }: PageProps<'/[locale]/support'>) {
  setRequestLocale(use(params).locale);
  return <SupportScreen />;
}
