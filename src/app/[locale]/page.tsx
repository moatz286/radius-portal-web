import { redirect } from '@/i18n/navigation';
import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';

/** The entry point sends everyone to sign in; the sign-in screen forwards people who already are. */
export default function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = use(params);
  setRequestLocale(locale);
  redirect({ href: '/login', locale });
}
