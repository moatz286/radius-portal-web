import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { SessionsScreen } from '@/components/admin/sessions';

export default function Page({ params }: PageProps<'/[locale]/sessions'>) {
  setRequestLocale(use(params).locale);
  return <SessionsScreen />;
}
