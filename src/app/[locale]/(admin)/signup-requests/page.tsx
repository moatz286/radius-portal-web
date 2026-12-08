import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { SignupRequestsScreen } from '@/components/admin/signup-requests';

export default function Page({ params }: PageProps<'/[locale]/signup-requests'>) {
  setRequestLocale(use(params).locale);
  return <SignupRequestsScreen />;
}
