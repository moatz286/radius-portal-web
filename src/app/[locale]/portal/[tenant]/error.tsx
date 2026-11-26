'use client';

import { useTranslations } from 'next-intl';

export default function PortalError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('Portal.errors');
  return (
    <section role="alert" className="flex flex-col items-start gap-3 py-10">
      <p>{t('unavailable')}</p>
      <button type="button" onClick={reset} className="rounded-xl border border-zinc-300 px-4 py-2.5 font-medium dark:border-zinc-700">
        {t('retry')}
      </button>
    </section>
  );
}
