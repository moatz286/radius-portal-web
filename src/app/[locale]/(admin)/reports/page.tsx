import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { ReportsScreen } from '@/components/admin/reports';

export default function Page({ params }: PageProps<'/[locale]/reports'>) {
  setRequestLocale(use(params).locale);
  return <ReportsScreen />;
}
