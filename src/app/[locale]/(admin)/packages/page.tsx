import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { PlatformTiersScreen } from '@/components/admin/platform-tiers';

export default function Page({ params }: PageProps<'/[locale]/packages'>) {
  setRequestLocale(use(params).locale);
  return <PlatformTiersScreen />;
}
