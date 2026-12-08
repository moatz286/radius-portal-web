import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { PlatformScreen } from '@/components/admin/platform';

export default function Page({ params }: PageProps<'/[locale]/system'>) {
  setRequestLocale(use(params).locale);
  return <PlatformScreen />;
}
