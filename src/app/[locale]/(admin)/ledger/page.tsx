import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { LedgerScreen } from '@/components/admin/ledger';

export default function Page({ params }: PageProps<'/[locale]/ledger'>) {
  setRequestLocale(use(params).locale);
  return <LedgerScreen />;
}
