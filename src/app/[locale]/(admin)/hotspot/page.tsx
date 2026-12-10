import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { HotspotScreen } from '@/components/admin/hotspot';

export default function Page({ params }: PageProps<'/[locale]/hotspot'>) {
  setRequestLocale(use(params).locale);
  return <HotspotScreen />;
}
