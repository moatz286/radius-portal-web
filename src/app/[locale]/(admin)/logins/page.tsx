import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { LoginsScreen } from '@/components/admin/logins';

export default function Page({ params }: PageProps<'/[locale]/logins'>) {
  setRequestLocale(use(params).locale);
  return <LoginsScreen />;
}
