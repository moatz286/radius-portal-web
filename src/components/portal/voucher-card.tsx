'use client';

import { useTranslations } from 'next-intl';
import { CopyButton } from './copy-button';

export function VoucherCard({ code, loginUrl }: { code: string; loginUrl?: string }) {
  const t = useTranslations('Portal.pay');
  return (
    <section aria-labelledby="voucher-title" className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 dark:border-emerald-700 dark:bg-emerald-950">
      <h2 id="voucher-title" className="text-lg font-semibold text-emerald-900 dark:text-emerald-100">
        {t('paidTitle')}
      </h2>
      <p className="mt-3 text-sm text-emerald-900/80 dark:text-emerald-100/80">{t('voucherLabel')}</p>
      <div className="mt-1 flex items-center justify-between gap-3">
        <output dir="ltr" data-testid="voucher-code" className="select-all break-all font-mono text-3xl font-bold tracking-widest text-emerald-950 dark:text-emerald-50">
          {code}
        </output>
        <CopyButton value={code} label={t('voucherLabel')} />
      </div>
      <p className="mt-4 text-sm">{t('voucherHelp')}</p>
      {loginUrl && (
        // The router's own login page, on the customer's network (see lib/hotspot: only such addresses get here).
        <form method="post" action={loginUrl} className="mt-4">
          <input type="hidden" name="username" value={code} />
          <input type="hidden" name="password" value={code} />
          <button type="submit" className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-base font-semibold text-white hover:bg-emerald-700">
            {t('connect')}
          </button>
        </form>
      )}
      <p className="mt-4 text-xs text-emerald-900/70 dark:text-emerald-100/70">{t('keepLink')}</p>
    </section>
  );
}
