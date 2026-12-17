import { isRtl } from '@/i18n/routing';

/**
 * The KartNet lockup, in the language's own version (the Arabic one puts the mark on the right) and, in a dark
 * colour scheme, the reverse version. `short` drops the "Sudan" line, for small sizes. The name is for screen readers.
 */
export function BrandLogo({ locale, name, short = false, onDark = false, className = 'h-8 w-auto' }: { locale: string; name: string; short?: boolean; onDark?: boolean; className?: string }) {
  const base = `/brand/kartnet-lockup-${isRtl(locale) ? 'ar' : 'en'}${short ? '-short' : ''}`;
  // On a dark surface (the admin menu) the light-on-dark version is used in every colour scheme.
  if (onDark) return <img src={`${base}-reverse.svg`} alt={name} className={className} />;
  return (
    <picture>
      <source media="(prefers-color-scheme: dark)" srcSet={`${base}-reverse.svg`} />
      <img src={`${base}.svg`} alt={name} className={className} />
    </picture>
  );
}
