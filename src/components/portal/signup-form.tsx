'use client';

import { useMutation } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { registerProvider } from '@/lib/api-client';
import { tierName } from '@/lib/platform-tiers';
import { useOfferedTiers } from './platform-pricing';
import { Link } from '@/i18n/navigation';
import { errorKey } from './errors';

const FIELD = 'min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900';

/** A company asks for a provider account. The hidden "website" field is for bots; people leave it empty. */
export function SignupForm({ tier }: { tier?: string }) {
  const t = useTranslations('Portal.platform.form');
  const locale = useLocale();
  const tiers = useOfferedTiers();
  const e = useTranslations('Portal');
  const [f, setF] = useState({ companyName: '', contactName: '', email: '', phone: '', password: '', confirm: '', tier: tier ?? '', desiredSlug: '', website: '' });
  const [tried, setTried] = useState(false);
  const set = (k: keyof typeof f) => (ev: { target: { value: string } }) => setF({ ...f, [k]: ev.target.value });
  const slugOk = f.desiredSlug === '' || /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(f.desiredSlug);
  const passOk = f.password.length >= 12 && f.password === f.confirm;
  // A package from the link that is not on offer must be chosen again.
  const tierOk = !!f.tier && (!tiers.data || tiers.data.some((x) => x.code === f.tier));
  const valid = tierOk && passOk && f.companyName.trim() && f.contactName.trim() && /.+@.+\..+/.test(f.email) && /^\+?[0-9 ()-]{7,20}$/.test(f.phone.trim()) && slugOk;
  const send = useMutation({
    mutationFn: () => registerProvider({ companyName: f.companyName.trim(), contactName: f.contactName.trim(), email: f.email.trim(), phone: f.phone.trim(), password: f.password, tier: f.tier, desiredSlug: f.desiredSlug || undefined, website: f.website || undefined }),
  });
  if (send.isSuccess) {
    return (
      <div role="status" className="flex flex-col gap-3 rounded-xl bg-emerald-50 p-5 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
        <p>{t('created', { email: send.data.email })}</p>
        <Link href="/login" className="self-start rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white hover:bg-emerald-700">{t('signInNow')}</Link>
      </div>
    );
  }
  const bad = (cond: boolean) => (tried && cond ? true : undefined);
  const label = (key: string, text: string, input: React.ReactNode) => (
    <label className="flex flex-col gap-1 text-sm font-medium">{text}{input}</label>
  );
  return (
    <form className="flex flex-col gap-4" noValidate onSubmit={(ev) => { ev.preventDefault(); setTried(true); if (valid) send.mutate(); }}>
      {label('company', t('company'), <input className={FIELD} value={f.companyName} maxLength={120} onChange={set('companyName')} aria-invalid={bad(!f.companyName.trim())} />)}
      {label('contact', t('contact'), <input className={FIELD} value={f.contactName} maxLength={120} onChange={set('contactName')} aria-invalid={bad(!f.contactName.trim())} />)}
      {label('email', t('email'), <input className={FIELD} type="email" dir="ltr" value={f.email} onChange={set('email')} aria-invalid={bad(!/.+@.+\..+/.test(f.email))} />)}
      {label('phone', t('phone'), <input className={FIELD} type="tel" dir="ltr" value={f.phone} onChange={set('phone')} aria-invalid={bad(!/^\+?[0-9 ()-]{7,20}$/.test(f.phone.trim()))} />)}
      {label('tier', t('tier'), (
        <select className={FIELD} value={tierOk && tiers.data ? f.tier : ''} onChange={set('tier')}>
          <option value="">{t('pickTier')}</option>
          {tiers.data?.map((x) => <option key={x.code} value={x.code}>{tierName(x, locale)}</option>)}
        </select>
      ))}
      {label('slug', t('slug'), <input className={FIELD} dir="ltr" autoComplete="off" value={f.desiredSlug} maxLength={40} onChange={(ev) => setF({ ...f, desiredSlug: ev.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} aria-invalid={bad(!slugOk)} />)}
      <p className="-mt-2 text-xs text-zinc-600 dark:text-zinc-400">{t('slugHint')}</p>
      {label('password', t('password'), <input className={FIELD} type="password" dir="ltr" autoComplete="new-password" value={f.password} onChange={set('password')} aria-invalid={bad(f.password.length < 12)} />)}
      <p className="-mt-2 text-xs text-zinc-600 dark:text-zinc-400">{t('passwordHint')}</p>
      {label('confirm', t('confirm'), <input className={FIELD} type="password" dir="ltr" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} aria-invalid={bad(f.password !== f.confirm)} />)}
      <div aria-hidden className="absolute -start-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label>
      </div>
      {tried && !valid && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{t('invalid')}</p>}
      {send.isError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-300">{e(errorKey(send.error, 'signup'))}</p>}
      <button type="submit" disabled={send.isPending} className="rounded-xl bg-emerald-600 px-4 py-3.5 text-base font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">{send.isPending ? t('sending') : t('send')}</button>
    </form>
  );
}
