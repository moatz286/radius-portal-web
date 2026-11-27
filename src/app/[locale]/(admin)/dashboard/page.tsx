import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { DashboardScreen } from '@/components/admin/dashboard';

export default function Page({ params }: PageProps<'/[locale]/dashboard'>) {
  setRequestLocale(use(params).locale);
  return <DashboardScreen />;
}
