import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { LoginForm } from '@/components/admin/login-form';

export default function Page({ params }: PageProps<'/[locale]/login'>) {
  setRequestLocale(use(params).locale);
  return <LoginForm />;
}
