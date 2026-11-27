import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { ResellersScreen } from '@/components/admin/resellers';

export default function Page({ params }: PageProps<'/[locale]/resellers'>) {
  setRequestLocale(use(params).locale);
  return <ResellersScreen />;
}
