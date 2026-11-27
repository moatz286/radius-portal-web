import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { WalletScreen } from '@/components/pos/wallet';

export default function Page({ params }: PageProps<'/[locale]/pos/wallet'>) {
  setRequestLocale(use(params).locale);
  return <WalletScreen />;
}
