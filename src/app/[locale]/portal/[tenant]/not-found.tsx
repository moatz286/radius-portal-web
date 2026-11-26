'use client';

import { useTranslations } from 'next-intl';

export default function PortalNotFound() {
  const t = useTranslations('Portal.notFound');
  return (
    <section className="py-10">
      <h1 className="text-xl font-semibold">{t('title')}</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">{t('body')}</p>
    </section>
  );
}
