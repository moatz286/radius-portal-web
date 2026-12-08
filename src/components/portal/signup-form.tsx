'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { submitSignup } from '@/lib/api-client';
import { PLATFORM_TIERS } from '@/lib/platform-tiers';
import { errorKey } from './errors';

const FIELD = 'min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900';

/** A company asks for a provider account. The hidden "website" field is for bots; people leave it empty. */
export function SignupForm({ tier }: { tier?: string }) {
  const t = useTranslations('Portal.platform.form');
  const tt = useTranslations('Portal.platform.tiers');
  const e = useTranslations('Portal');
  const [f, setF] = useState({ companyName: '', contactName: '', email: '', phone: '', tier: tier ?? '', desiredSlug: '', message: '', website: '' });
  const [tried, setTried] = useState(false);
  const set = (k: keyof typeof f) => (ev: { target: { value: string } }) => setF({ ...f, [k]: ev.target.value });
  const slugOk = f.desiredSlug === '' || /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(f.desiredSlug);
  const valid = f.companyName.trim() && f.contactName.trim() && /.+@.+\..+/.test(f.email) && /^\+?[0-9 ()-]{7,20}$/.test(f.phone.trim()) && slugOk;
  const send = useMutation({
    mutationFn: () => submitSignup({ companyName: f.companyName.trim(), contactName: f.contactName.trim(), email: f.email.trim(), phone: f.phone.trim(), tier: f.tier || undefined, desiredSlug: f.desiredSlug || undefined, message: f.message.trim() || undefined, website: f.website || undefined }),
  });
  if (send.isSuccess) return <p role="status" className="rounded-xl bg-emerald-50 p-5 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">{t('thanks')}</p>;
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
        <select className={FIELD} value={f.tier} onChange={set('tier')}>
          <option value="">{t('noTier')}</option>
          {[...PLATFORM_TIERS].sort((a, b) => a.price - b.price).map((x) => <option key={x.code} value={x.code}>{tt(`${x.code}.name`)}</option>)}
        </select>
      ))}
      {label('slug', t('slug'), <input className={FIELD} dir="ltr" value={f.desiredSlug} maxLength={40} onChange={(ev) => setF({ ...f, desiredSlug: ev.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} aria-invalid={bad(!slugOk)} />)}
      <p className="-mt-2 text-xs text-zinc-600 dark:text-zinc-400">{t('slugHint')}</p>
      {label('message', t('message'), <textarea className={FIELD} rows={3} maxLength={1000} value={f.message} onChange={set('message')} />)}
      <div aria-hidden className="absolute -start-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label>
      </div>
      {tried && !valid && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{t('invalid')}</p>}
      {send.isError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-300">{e(errorKey(send.error, 'purchase'))}</p>}
      <button type="submit" disabled={send.isPending} className="rounded-xl bg-emerald-600 px-4 py-3.5 text-base font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">{send.isPending ? t('sending') : t('send')}</button>
    </form>
  );
}
