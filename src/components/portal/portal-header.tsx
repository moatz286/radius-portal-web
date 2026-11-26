'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Link, usePathname } from '@/i18n/navigation';

export function PortalHeader() {
  const t = useTranslations('Portal');
  const locale = useLocale();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const other = locale === 'ar' ? 'en' : 'ar';
  return (
    <header className="flex items-center justify-between py-4">
      <span className="text-lg font-semibold">{t('brand')}</span>
      <Link
        href={`${pathname}${search ? `?${search}` : ''}`}
        locale={other}
        className="rounded-full border border-zinc-300 px-3 py-1 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
        lang={other}
      >
        {t('language')}
      </Link>
    </header>
  );
}
