import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { SettingsScreen } from '@/components/admin/settings';

export default function Page({ params }: PageProps<'/[locale]/settings'>) {
  setRequestLocale(use(params).locale);
  return <SettingsScreen />;
}
