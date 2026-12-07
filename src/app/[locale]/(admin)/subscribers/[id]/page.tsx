import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { use } from 'react';
import { SubscriberDetailScreen } from '@/components/admin/subscriber-detail';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function Page({ params }: PageProps<'/[locale]/subscribers/[id]'>) {
  const { locale, id } = use(params);
  setRequestLocale(locale);
  if (!UUID.test(id)) notFound();
  return <SubscriberDetailScreen id={id} />;
}
