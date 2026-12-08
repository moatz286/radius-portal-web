'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';

/** The top bar of the public home page: the provider's name, links to its sections, and the language switch. */
export function HomeHeader({ name }: { name: string }) {
  const t = useTranslations('Portal');
  const locale = useLocale();
  const pathname = usePathname();
  const other = locale === 'ar' ? 'en' : 'ar';
  return (
    <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <a href="#home" className="text-lg font-semibold">{name}</a>
        <nav aria-label={t('home.menu')} className="flex items-center gap-1 text-sm sm:gap-3">
          <a href="#how" className="hidden rounded-lg px-2 py-2 hover:bg-zinc-100 sm:inline dark:hover:bg-zinc-800">{t('home.howTitle')}</a>
          <a href="#plans" className="rounded-lg px-2 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800">{t('home.plansLink')}</a>
          <Link href="/login" className="rounded-lg px-2 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800">{t('home.staffSignIn')}</Link>
          <Link href={pathname} locale={other} lang={other} className="rounded-full border border-zinc-300 px-3 py-1 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">{t('language')}</Link>
        </nav>
      </div>
    </header>
  );
}
