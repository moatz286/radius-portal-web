import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { PlansScreen } from '@/components/admin/plans';

export default function Page({ params }: PageProps<'/[locale]/plans'>) {
  setRequestLocale(use(params).locale);
  return <PlansScreen />;
}
