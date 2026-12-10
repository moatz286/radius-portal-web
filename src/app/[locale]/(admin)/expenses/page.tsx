import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { ExpensesScreen } from '@/components/admin/expenses';

export default function Page({ params }: PageProps<'/[locale]/expenses'>) {
  setRequestLocale(use(params).locale);
  return <ExpensesScreen />;
}
