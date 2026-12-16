'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useRouter, usePathname } from '@/i18n/navigation';
import { signIn } from '@/lib/admin-api';
import { ApiError } from '@/lib/api-client';
import { Button, TextField } from '@/components/ui/ui';
import { InlineError } from '@/components/ui/states';
import { homeFor, rememberExpiry, takeExpiredFlag, useMe } from './auth';

export function LoginForm() {
  const t = useTranslations('Auth');
  const locale = useLocale();
  const other = locale === 'ar' ? 'en' : 'ar';
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Sent here because the session ended: say so, once.
  const [expired] = useState(takeExpiredFlag);

  // Someone who is already signed in has nothing to do here.
  useEffect(() => {
    if (me.data) router.replace(homeFor(me.data.role));
  }, [me.data, router]);

  const login = useMutation({
    mutationFn: () => signIn(email.trim(), password),
    onSuccess: ({ user, expiresAt }) => {
      rememberExpiry(expiresAt);
      qc.setQueryData(['me'], user);
      router.replace(homeFor(user.role));
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (email.trim() && password) login.mutate();
  };
  const wrong = login.error instanceof ApiError && login.error.status === 401;

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl border border-zinc-200 shadow-soft bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <div>
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{t('subtitle')}</p>
      </div>
      {expired && (
        <p role="status" data-testid="expired-notice" className="rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          {t('expired')}
        </p>
      )}
      <TextField label={t('email')} type="email" ltr autoComplete="username" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <TextField label={t('password')} type="password" ltr autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      {wrong ? (
        <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">
          {t('wrong')}
        </p>
      ) : (
        <InlineError error={login.error} />
      )}
      <Button type="submit" disabled={login.isPending}>
        {login.isPending ? t('signingIn') : t('signIn')}
      </Button>
      <Link href={pathname} locale={other} lang={other} className="self-center text-sm underline">
        {t('language')}
      </Link>
    </form>
  );
}
