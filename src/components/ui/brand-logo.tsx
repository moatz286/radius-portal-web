import { isRtl } from '@/i18n/routing';

/**
 * The KartNet lockup, in the language's own version (the Arabic one puts the mark on the right) and, in a dark
 * colour scheme, the reverse version. `short` drops the "Sudan" line, for small sizes. The name is for screen readers.
 */
export function BrandLogo({ locale, name, short = false, className = 'h-8 w-auto' }: { locale: string; name: string; short?: boolean; className?: string }) {
  const base = `/brand/kartnet-lockup-${isRtl(locale) ? 'ar' : 'en'}${short ? '-short' : ''}`;
  return (
    <picture>
      <source media="(prefers-color-scheme: dark)" srcSet={`${base}-reverse.svg`} />
      <img src={`${base}.svg`} alt={name} className={className} />
    </picture>
  );
}
