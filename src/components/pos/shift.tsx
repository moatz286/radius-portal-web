'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { closeShift, currentShift, listShifts, listUsers, openShift } from '@/lib/admin-api';
import type { Shift } from '@/lib/admin-types';
import { hasCode } from '@/lib/error-codes';
import { formatMoney } from '@/lib/format';
import { cleanAmountInput, parseMoney } from '@/lib/input';
import { formatDateTime } from '@/lib/khartoum';
import { cents } from '@/lib/money';
import { useScope } from '@/components/admin/auth';
import { NeedsTenant } from '@/components/admin/shell';
import { Modal } from '@/components/ui/modal';
import { LoadMore } from '@/components/ui/load-more';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField, cx } from '@/components/ui/ui';

function Row({ label, value, strong = false, testId }: { label: string; value: React.ReactNode; strong?: boolean; testId?: string }) {
  return (
    <>
      <dt className="text-zinc-600 dark:text-zinc-400">{label}</dt>
      <dd data-testid={testId} className={cx('text-end', strong && 'text-lg font-bold')}>{value}</dd>
    </>
  );
}

/** Short when negative, over when positive, balanced at zero. */
export function Variance({ value }: { value: string }) {
  const t = useTranslations('Pos.shift');
  const locale = useLocale();
  const c = cents(value);
  if (c === 0) return <span className="font-bold text-emerald-800 dark:text-emerald-300" data-testid="variance">{t('balanced')}</span>;
  return (
    <span className={cx('font-bold', c < 0 ? 'text-red-700 dark:text-red-400' : 'text-amber-800 dark:text-amber-300')} data-testid="variance">
      {c < 0 ? t('short', { amount: formatMoney(String(Math.abs(c) / 100), locale) }) : t('over', { amount: formatMoney(String(c / 100), locale) })}
    </span>
  );
}

export function ShiftCard({ shift, showCashier = false, onClose }: { shift: Shift; showCashier?: boolean; onClose?: () => void }) {
  const t = useTranslations('Pos.shift');
  const locale = useLocale();
  const m = (a: string) => formatMoney(a, locale);
  const tot = shift.totals;
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {showCashier && <p className="font-semibold"><bdi dir="ltr">{shift.cashier.email}</bdi>{shift.cashier.resellerName && ` · ${shift.cashier.resellerName}`}</p>}
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {t('openedAt', { when: formatDateTime(shift.openedAt, locale) })}
            {shift.closedAt && ` · ${t('closedAt', { when: formatDateTime(shift.closedAt, locale) })}`}
          </p>
        </div>
        <Badge tone={shift.status === 'OPEN' ? 'good' : 'neutral'}>{t(`status.${shift.status}`)}</Badge>
      </div>
      <dl className="grid grid-cols-2 gap-y-1 text-sm">
        <Row label={t('openingFloat')} value={m(shift.openingFloat)} />
        <Row label={t('salesCount')} value={tot.salesCount} testId="sales-count" />
        <Row label={t('vouchersSold')} value={tot.vouchersSold} />
        <Row label={t('retailTotal')} value={m(tot.retailTotal)} />
        {cents(tot.walletCost) > 0 && <Row label={t('walletCost')} value={m(tot.walletCost)} />}
        <Row label={t('cashTotal')} value={m(tot.cashTotal)} />
        {tot.refundCount > 0 && <Row label={t('refunds', { count: tot.refundCount })} value={m(tot.refunds)} />}
        {cents(tot.cashRefunds) > 0 && <Row label={t('cashRefunds')} value={m(tot.cashRefunds)} />}
        <Row label={t('expectedCash')} value={m(shift.expectedCash)} strong testId="expected-cash" />
        {shift.countedCash !== null && <Row label={t('countedCash')} value={m(shift.countedCash)} testId="counted-cash" />}
        {shift.variance !== null && <Row label={t('variance')} value={<Variance value={shift.variance} />} />}
      </dl>
      {shift.notes && <p className="text-sm text-zinc-600 dark:text-zinc-400">{shift.notes}</p>}
      {onClose && shift.status === 'OPEN' && (
        <Button variant="secondary" onClick={onClose} className="self-start">{t('closeShift')}</Button>
      )}
    </Card>
  );
}

function CloseShiftModal({ shift, onDone, onCancel }: { shift: Shift; onDone: (closed: Shift) => void; onCancel: () => void }) {
  const t = useTranslations('Pos.shift');
  const tc = useTranslations('Admin');
  const locale = useLocale();
  const qc = useQueryClient();
  const [counted, setCounted] = useState('');
  const [notes, setNotes] = useState('');
  const value = parseMoney(counted);
  const close = useMutation({
    mutationFn: () => closeShift(shift.id, { countedCash: value!, ...(notes.trim() ? { notes: notes.trim() } : {}) }),
    onSuccess: (closed) => {
      void qc.invalidateQueries({ queryKey: ['shift-current'] });
      void qc.invalidateQueries({ queryKey: ['shifts'] });
      onDone(closed);
    },
    // Closed already (by the cashier or an admin): show how it stands now.
    onError: (e) => {
      if (hasCode(e, 'SHIFT_CLOSED')) {
        void qc.invalidateQueries({ queryKey: ['shift-current'] });
        void qc.invalidateQueries({ queryKey: ['shifts'] });
      }
    },
  });
  return (
    <Modal title={t('closeTitle')} onClose={onCancel} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (value !== null) close.mutate(); }}>
        <p className="text-sm">{t('closeHelp', { expected: formatMoney(shift.expectedCash, locale) })}</p>
        <TextField label={t('countedCash')} hint={t('countedHint')} inputMode="decimal" ltr autoFocus value={counted} onChange={(e) => setCounted(cleanAmountInput(e.target.value))} error={counted && value === null ? t('amountInvalid') : null} />
        <TextField label={t('notes')} value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} />
        <InlineError error={close.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel}>{tc('actions.cancel')}</Button>
          <Button type="submit" variant="danger" disabled={value === null || close.isPending}>{t('closeShift')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function OpenShiftForm() {
  const t = useTranslations('Pos.shift');
  const qc = useQueryClient();
  const [floatText, setFloatText] = useState('');
  const [notes, setNotes] = useState('');
  const amount = floatText ? parseMoney(floatText) : '0';
  const open = useMutation({
    mutationFn: () => openShift({ ...(floatText ? { openingFloat: amount! } : {}), ...(notes.trim() ? { notes: notes.trim() } : {}) }),
    // SHIFT_ALREADY_OPEN (another tab or device): the current shift is shown after this refetch, next to the message.
    onSettled: () => void qc.invalidateQueries({ queryKey: ['shift-current'] }),
  });
  return (
    <Card>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (amount !== null) open.mutate(); }}>
        <h2 className="text-lg font-semibold">{t('noOpenTitle')}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('noOpenHint')}</p>
        <TextField label={t('openingFloat')} hint={t('floatHint')} inputMode="decimal" ltr value={floatText} onChange={(e) => setFloatText(cleanAmountInput(e.target.value))} error={floatText && amount === null ? t('amountInvalid') : null} />
        <TextField label={t('notes')} value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} />
        <InlineError error={open.error} />
        <Button type="submit" disabled={amount === null || open.isPending} className="min-h-12">{open.isPending ? t('opening') : t('openShift')}</Button>
      </form>
    </Card>
  );
}

function CurrentShift() {
  const t = useTranslations('Pos.shift');
  const q = useQuery({ queryKey: ['shift-current'], queryFn: currentShift, refetchInterval: 30_000 });
  const [closing, setClosing] = useState(false);
  const [closed, setClosed] = useState<Shift | null>(null);
  if (q.isPending) return <LoadingBlock rows={2} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  return (
    <>
      {closed && (
        <section aria-labelledby="closed-h" className="flex flex-col gap-3">
          <h2 id="closed-h" className="text-lg font-semibold">{t('closedTitle')}</h2>
          <ShiftCard shift={closed} />
        </section>
      )}
      {q.data ? (
        <section aria-labelledby="cur-h" className="flex flex-col gap-3">
          <h2 id="cur-h" className="text-lg font-semibold">{t('current')}</h2>
          <ShiftCard shift={q.data} onClose={() => { setClosed(null); setClosing(true); }} />
          {closing && <CloseShiftModal shift={q.data} onCancel={() => setClosing(false)} onDone={(s) => { setClosing(false); setClosed(s); }} />}
        </section>
      ) : (
        <OpenShiftForm />
      )}
    </>
  );
}

/** Shifts newest first, with their totals. A cashier sees their own; an admin sees the tenant's and can filter by cashier. */
export function ShiftHistory({ admin = false }: { admin?: boolean }) {
  const t = useTranslations('Pos.shift');
  const { tenantId } = useScope();
  const [status, setStatus] = useState<'' | 'OPEN' | 'CLOSED'>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [userId, setUserId] = useState('');
  const [closing, setClosing] = useState<Shift | null>(null);
  const users = useQuery({ queryKey: ['users', tenantId], queryFn: () => listUsers(tenantId), enabled: admin, staleTime: 5 * 60_000 });
  const rangeOk = !from || !to || from <= to;
  const filter = { tenantId, status: status || undefined, from: from || undefined, to: to || undefined, userId: userId || undefined };
  const q = useInfiniteQuery({
    queryKey: ['shifts', filter],
    queryFn: ({ pageParam }) => listShifts(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
    enabled: rangeOk,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <section aria-labelledby="hist-h" className="flex flex-col gap-3">
      <h2 id="hist-h" className="text-lg font-semibold">{t('history')}</h2>
      <Card className="grid grid-cols-2 gap-3">
        <SelectField label={t('statusFilter')} value={status} onChange={(e) => setStatus(e.target.value as '' | 'OPEN' | 'CLOSED')}>
          <option value="">{t('all')}</option>
          <option value="OPEN">{t('status.OPEN')}</option>
          <option value="CLOSED">{t('status.CLOSED')}</option>
        </SelectField>
        {admin && (
          <SelectField label={t('cashier')} value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">{t('all')}</option>
            {users.data?.map((u) => <option key={u.id} value={u.id}>{u.email}</option>)}
          </SelectField>
        )}
        <TextField label={t('from')} type="date" ltr max={to || undefined} value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField label={t('to')} type="date" ltr min={from || undefined} value={to} onChange={(e) => setTo(e.target.value)} />
        {!rangeOk && <p role="alert" className="col-span-2 text-sm font-medium text-red-700 dark:text-red-400">{t('badRange')}</p>}
      </Card>
      {q.isPending && rangeOk && <LoadingBlock rows={2} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState title={t('empty')} />}
      <ul className="flex flex-col gap-3">
        {items.map((s) => (
          <li key={s.id}>
            <ShiftCard shift={s} showCashier={admin} onClose={admin ? () => setClosing(s) : undefined} />
          </li>
        ))}
      </ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
      {closing && <CloseShiftModal shift={closing} onCancel={() => setClosing(null)} onDone={() => setClosing(null)} />}
    </section>
  );
}

export function ShiftScreen() {
  const t = useTranslations('Pos.shift');
  const { user } = useScope();
  // A platform operator has no till: shifts belong to the users of a provider.
  if (user.role === 'SUPER_ADMIN') return <><PageHeader title={t('title')} /><EmptyState title={t('operatorNone')} /></>;
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <CurrentShift />
      <ShiftHistory />
    </>
  );
}

/** The admin's view of every shift in the provider. */
export function ShiftsAdminScreen() {
  const t = useTranslations('Pos.shift');
  return (
    <>
      <PageHeader title={t('adminTitle')} subtitle={t('adminSubtitle')} />
      <NeedsTenant>
        <ShiftHistory admin />
      </NeedsTenant>
    </>
  );
}
