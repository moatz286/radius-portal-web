import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { ActivityScreen } from '@/components/admin/activity';

export default function Page({ params }: PageProps<'/[locale]/activity'>) {
  setRequestLocale(use(params).locale);
  return <ActivityScreen />;
}
