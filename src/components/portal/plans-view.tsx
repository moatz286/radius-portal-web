import { setRequestLocale, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Link } from '@/i18n/navigation';
import { PlanPicker } from '@/components/portal/plan-picker';
import { ApiError, getPortalInfo } from '@/lib/api-client';

/** The provider's name and the plans a customer can buy; shared by the provider's portal page and the home page. */
export async function PlansView({ locale, tenant }: { locale: string; tenant: string }) {
  setRequestLocale(locale);
  const t = await getTranslations('Portal.plans');
  const th = await getTranslations('Portal.home');
  let info;
  try {
    info = await getPortalInfo(tenant);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e; // the error boundary offers a retry
  }
  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold">{info.name}</h1>
        <p className="mt-1 text-lg">{t('title')}</p>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{t('subtitle')}</p>
      </div>
      <section aria-labelledby="use-voucher" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
        <h2 id="use-voucher" className="font-semibold">{th('voucherTitle')}</h2>
        <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">{th('voucherBody')}</p>
      </section>
      <Link href={`/portal/${tenant}/account`} className="self-start text-sm font-semibold text-emerald-700 underline dark:text-emerald-400">{th('accountLink')}</Link>
      <PlanPicker tenant={tenant} info={info} />
    </>
  );
}


/** Shapes only, no words: the language is not known yet at this point. */
export function PlansSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <div className="h-8 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      {[0, 1].map((i) => (
        <div key={i} className="h-44 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
      ))}
    </div>
  );
}
