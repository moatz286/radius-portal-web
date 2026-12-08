import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { CardDesignsScreen } from '@/components/admin/card-designs';

export default function Page({ params }: PageProps<'/[locale]/card-designs'>) {
  setRequestLocale(use(params).locale);
  return <CardDesignsScreen />;
}
