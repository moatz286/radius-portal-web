'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { BrandLogo } from '@/components/ui/brand-logo';

export interface HomeSection { href: string; label: string }

/**
 * The top bar of the public pages: the name, links to the page's sections, staff sign-in, and the language switch.
 * Without `sections` it shows the provider home's own (How it works, Plans).
 */
export function HomeHeader({ name, sections, signInLabel, homeHref, logo }: { name: string; logo?: boolean; sections?: HomeSection[]; signInLabel?: string; homeHref?: string }) {
  const t = useTranslations('Portal');
  const locale = useLocale();
  const pathname = usePathname();
  const other = locale === 'ar' ? 'en' : 'ar';
  const links = sections ?? [{ href: '#how', label: t('home.howTitle') }, { href: '#plans', label: t('home.plansLink') }];
  return (
    <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        {homeHref ? <Link href={homeHref} className="text-lg font-semibold">{logo ? <BrandLogo locale={locale} name={name} className="h-9 w-auto" /> : name}</Link> : <a href="#home" className="text-lg font-semibold">{logo ? <BrandLogo locale={locale} name={name} short className="h-9 w-auto" /> : name}</a>}
        <nav aria-label={t('home.menu')} className="flex items-center gap-1 text-sm sm:gap-3">
          {links.map((l) => <a key={l.href} href={l.href} className="rounded-lg px-2 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800">{l.label}</a>)}
          <Link href="/login" className="rounded-lg px-2 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800">{signInLabel ?? t('home.staffSignIn')}</Link>
          <Link href={pathname} locale={other} lang={other} className="rounded-full border border-zinc-300 px-3 py-1 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">{t('language')}</Link>
        </nav>
      </div>
    </header>
  );
}
