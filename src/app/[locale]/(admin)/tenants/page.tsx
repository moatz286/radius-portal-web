import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { TenantsScreen } from '@/components/admin/tenants';

export default function Page({ params }: PageProps<'/[locale]/tenants'>) {
  setRequestLocale(use(params).locale);
  return <TenantsScreen />;
}
