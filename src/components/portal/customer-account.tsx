'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, useSyncExternalStore } from 'react';
import { ApiError, customerAddOns, customerBuyAddOn, customerLedger, customerLogin, customerMe, customerPassword, customerRenew, type CustomerAccount } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { formatDateTime } from '@/lib/khartoum';
import { Badge, Button, Card, TextField } from '@/components/ui/ui';
import { errorKey } from './errors';

const KEY = 'kn_customer';
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
/** Kept for this tab only: a phone is often shared, and closing the page signs out. */
function setToken(token: string | null) {
  if (token) window.sessionStorage.setItem(KEY, token);
  else window.sessionStorage.removeItem(KEY);
  listeners.forEach((fn) => fn());
}

function Problem({ error, login }: { error: unknown; login?: boolean }) {
  const t = useTranslations('Portal');
  if (!error) return null;
  const code = error instanceof ApiError ? error.code : null;
  const known = ['APP_NOT_ENABLED', 'APP_ACCOUNT_LOCKED', 'APP_PERMISSION_DENIED', 'SUBSCRIBER_DISABLED', 'SUBSCRIBER_BALANCE_INSUFFICIENT'];
  const text = code && known.includes(code) ? t(`account.errors.${code}` as 'account.errors.APP_NOT_ENABLED') : login && error instanceof ApiError && error.status === 401 ? t('account.errors.wrong') : t(errorKey(error, 'load'));
  return <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{text}</p>;
}

function SignIn() {
  const t = useTranslations('Portal.account');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const run = useMutation({ mutationFn: () => customerLogin(username.trim(), password), onSuccess: (r) => setToken(r.accessToken) });
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (username.trim() && password) run.mutate(); }}>
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('signInHint')}</p>
      <TextField label={t('username')} ltr autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
      <TextField label={t('password')} type="password" ltr autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <Problem error={run.error} login />
      <Button type="submit" disabled={!username.trim() || !password || run.isPending}>{t('signIn')}</Button>
    </form>
  );
}

/**
 * A paid action behind a second press. The key stays the same until the action succeeds, so pressing again after a lost answer cannot
 * charge twice.
 */
function PayButton({ label, confirm, run, onDone }: { label: string; confirm: string; run: (key: string) => Promise<unknown>; onDone: () => void }) {
  const t = useTranslations('Portal.account');
  const [asking, setAsking] = useState(false);
  const key = useRef<string | null>(null);
  const pay = useMutation({
    mutationFn: () => run((key.current ??= crypto.randomUUID())),
    onSuccess: () => { key.current = null; setAsking(false); onDone(); },
  });
  if (!asking) return <Button variant="secondary" onClick={() => { pay.reset(); setAsking(true); }}>{label}</Button>;
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-amber-50 p-3 dark:bg-amber-950">
      <p className="text-sm">{confirm}</p>
      <Problem error={pay.error} />
      <div className="flex gap-2">
        <Button onClick={() => pay.mutate()} disabled={pay.isPending}>{t('confirm')}</Button>
        <Button variant="secondary" onClick={() => setAsking(false)} disabled={pay.isPending}>{t('cancel')}</Button>
      </div>
    </div>
  );
}

function AddOns({ token, onDone }: { token: string; onDone: () => void }) {
  const t = useTranslations('Portal.account');
  const locale = useLocale();
  const q = useQuery({ queryKey: ['customer-addons', token], queryFn: () => customerAddOns(token) });
  if (q.error) return <Problem error={q.error} />;
  if (!q.data?.length) return null;
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-semibold">{t('addOns')}</h2>
      <ul className="flex flex-col gap-3">
        {q.data.map((a) => (
          <li key={a.id} className="flex flex-col gap-1">
            <p className="flex justify-between gap-2 text-sm"><span>{a.name}</span><span>{formatMoney(a.price, locale)}</span></p>
            <PayButton label={t('buy')} confirm={t('buyConfirm', { name: a.name, price: formatMoney(a.price, locale) })} run={(k) => customerBuyAddOn(token, a.id, k)} onDone={onDone} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

const KINDS = ['TOPUP', 'DEBT', 'RENEWAL', 'ADDON', 'REFUND'];

function Ledger({ token }: { token: string }) {
  const t = useTranslations('Portal.account');
  const locale = useLocale();
  const q = useInfiniteQuery({ queryKey: ['customer-ledger', token], queryFn: ({ pageParam }) => customerLedger(token, pageParam), initialPageParam: undefined as string | undefined, getNextPageParam: (p) => p.nextCursor ?? undefined });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="font-semibold">{t('ledger')}</h2>
      <Problem error={q.error} />
      {q.data && items.length === 0 && <p className="text-sm">{t('ledgerEmpty')}</p>}
      <ul className="flex flex-col divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
        {items.map((e) => (
          <li key={e.id} className="flex justify-between gap-2 py-2">
            <span>{KINDS.includes(e.kind) ? t(`kind.${e.kind}` as 'kind.RENEWAL') : e.kind}<br /><span className="text-xs text-zinc-600 dark:text-zinc-400">{formatDateTime(e.createdAt, locale)}</span></span>
            <span className="text-end">{formatMoney(e.amount, locale)}<br /><span className="text-xs text-zinc-600 dark:text-zinc-400">{t('after', { balance: formatMoney(e.balanceAfter, locale) })}</span></span>
          </li>
        ))}
      </ul>
      {q.hasNextPage && <Button variant="secondary" onClick={() => void q.fetchNextPage()} disabled={q.isFetchingNextPage}>{t('more')}</Button>}
    </Card>
  );
}

function ChangePassword({ token }: { token: string }) {
  const t = useTranslations('Portal.account');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  // The new password ends every session, this one too.
  const run = useMutation({ mutationFn: () => customerPassword(token, current, next), onSuccess: () => setToken(null) });
  return (
    <Card>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (current && next) run.mutate(); }}>
        <h2 className="font-semibold">{t('changePassword')}</h2>
        <TextField label={t('currentPassword')} type="password" ltr autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        <TextField label={t('newPassword')} hint={t('newPasswordHint')} type="password" ltr autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        <Problem error={run.error} login />
        <Button type="submit" variant="secondary" disabled={!current || !next || run.isPending}>{t('changePassword')}</Button>
      </form>
    </Card>
  );
}

function Account({ token, me }: { token: string; me: CustomerAccount }) {
  const t = useTranslations('Portal.account');
  const locale = useLocale();
  const qc = useQueryClient();
  const refresh = () => { for (const k of ['customer-me', 'customer-ledger']) void qc.invalidateQueries({ queryKey: [k] }); };
  const owes = Number(me.balance) < 0;
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">{me.fullName}</h1>
          <p dir="ltr" className="text-start font-mono text-sm">{me.username}</p>
        </div>
        <Button variant="secondary" onClick={() => setToken(null)}>{t('signOut')}</Button>
      </div>
      <Card>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{owes ? t('owed') : t('balance')}</p>
        <p data-testid="balance" className="text-2xl font-bold">{formatMoney(owes ? me.balance.replace('-', '') : me.balance, locale)}</p>
      </Card>
      <Card className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">{me.plan?.name ?? t('noPlan')}</h2>
          <Badge tone={me.status === 'ACTIVE' ? 'good' : 'warn'}>{me.status === 'ACTIVE' ? t('active') : t('inactive')}</Badge>
        </div>
        {me.expiresAt && <p className="text-sm">{t('expires', { date: formatDateTime(me.expiresAt, locale) })}</p>}
        {me.permissions.renew && me.plan && <PayButton label={t('renew')} confirm={t('renewConfirm', { price: formatMoney(me.plan.price, locale) })} run={(k) => customerRenew(token, k)} onDone={refresh} />}
      </Card>
      {me.permissions.buyAddOns && <AddOns token={token} onDone={refresh} />}
      {me.permissions.viewLedger && <Ledger token={token} />}
      {me.permissions.changePassword && <ChangePassword token={token} />}
    </>
  );
}

function SignedIn({ token }: { token: string }) {
  const t = useTranslations('Portal.account');
  const q = useQuery({ queryKey: ['customer-me', token], queryFn: () => customerMe(token), retry: (n, e) => n < 1 && !(e instanceof ApiError && e.status === 401) });
  // The session ended (time, or a new password): ask to sign in again.
  if (q.error instanceof ApiError && q.error.status === 401) return <SignIn />;
  if (q.data) return <Account token={token} me={q.data} />;
  if (q.error) return <><Problem error={q.error} /><Button variant="secondary" onClick={() => setToken(null)}>{t('signOut')}</Button></>;
  return <div aria-busy="true" className="h-44 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />;
}

/** A customer's own account: balance, plan, renewal from the balance, and movements. What shows is what the provider allows. */
export function CustomerAccountView() {
  const token = useSyncExternalStore(subscribe, () => window.sessionStorage.getItem(KEY), () => null);
  return token ? <SignedIn key={token} token={token} /> : <SignIn />;
}
