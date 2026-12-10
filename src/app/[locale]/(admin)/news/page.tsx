import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { NewsScreen } from '@/components/admin/notices';

export default function Page({ params }: PageProps<'/[locale]/news'>) {
  setRequestLocale(use(params).locale);
  return <NewsScreen />;
}
