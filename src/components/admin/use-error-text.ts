'use client';

import { useLocale, useTranslations } from 'next-intl';
import { errorMessageKey, moneyField } from '@/lib/error-codes';
import { formatMoney } from '@/lib/format';

/** The words for a failed call, in the page's language, with the amounts some codes carry filled in. */
export function useErrorText(): (error: unknown) => string {
  const t = useTranslations('Admin.errors');
  const locale = useLocale();
  return (error) => {
    const key = errorMessageKey(error);
    const money = (f: string) => {
      const v = moneyField(error, f);
      return v === null ? '—' : formatMoney(v, locale);
    };
    return t(key as 'generic', { available: money('available'), retailTotal: money('retailTotal'), received: money('received') });
  };
}
