import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { MonitoringScreen } from '@/components/admin/monitoring';

export default function Page({ params }: PageProps<'/[locale]/monitoring'>) {
  setRequestLocale(use(params).locale);
  return <MonitoringScreen />;
}
