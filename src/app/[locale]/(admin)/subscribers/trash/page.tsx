import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { TrashScreen } from '@/components/admin/subscriber-trash';

export default function Page({ params }: PageProps<'/[locale]/subscribers/trash'>) {
  setRequestLocale(use(params).locale);
  return <TrashScreen />;
}
