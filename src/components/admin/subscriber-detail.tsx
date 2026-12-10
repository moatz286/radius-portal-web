'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import {
  disableSubscriber, disconnectSubscriber, enableSubscriber, exportSubscriberSessions, getSubscriber, getSubscriberLedger, getUsageHistory, listGroups, listPlans,
  buyAddOn, listAddOns, listSubscriberSessions, refundSubscriberCharge, renewSubscriber, resetSubscriberPassword, topUpSubscriber, updateSubscriber,
} from '@/lib/admin-api';
import type { SubscriberDetail, SubscriberQuota, UsageDay } from '@/lib/admin-types';
import { downloadBlob } from '@/lib/csv';
import { describeBytes, formatMoney, formatSeconds } from '@/lib/format';
import { cleanAmountInput, parseAmount, parseInteger } from '@/lib/input';
import { addDays, formatDateTime, formatDay, khartoumDay } from '@/lib/khartoum';
import { newKey } from '@/lib/pos-pending';
import { CopyButton } from '@/components/portal/copy-button';
import { LoadMore } from '@/components/ui/load-more';
import { Modal } from '@/components/ui/modal';
import { ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { ExtensionsSection } from './extensions-section';
import { DaysLeft, STATUS_TONE } from './subscribers';

function useBytes() {
  const u = useTranslations('Admin.units');
  return (bytes: number) => {
    const b = describeBytes(bytes);
    return u(b.unit, { value: b.value });
  };
}

function Section({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-zinc-600 dark:text-zinc-400">{label}</dt>
      <dd className="text-sm font-medium">{children}</dd>
    </div>
  );
}

function QuotaBar({ quota }: { quota: SubscriberQuota }) {
  const t = useTranslations('Admin.subscribers');
  const bytes = useBytes();
  const { data, time } = quota;
  const lines: ReactNode[] = [];
  if (data.capBytes !== null && data.remainingBytes !== null) {
    const pct = Math.min(100, Math.round((data.usedBytes / data.capBytes) * 100));
    lines.push(
      <div key="d">
        <p className="text-sm">{t('dataUsed', { used: bytes(data.usedBytes), cap: bytes(data.capBytes) })}</p>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t('dataBar')}>
          <div className={`h-full ${pct >= 90 ? 'bg-red-600' : 'bg-emerald-600'}`} style={{ width: `${pct}%` }} />
        </div>
      </div>,
    );
  }
  if (time.capSeconds !== null) lines.push(<p key="t" className="text-sm">{t('timeUsed', { used: formatSeconds(time.usedSeconds), cap: formatSeconds(time.capSeconds) })}</p>);
  if (lines.length === 0) return <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('noCaps')}</p>;
  return <div className="flex flex-col gap-2">{lines}</div>;
}

// ---- actions

function RenewModal({ s, onClose }: { s: SubscriberDetail; onClose: () => void }) {
  const t = useTranslations('Admin.subscribers');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const plans = useQuery({ queryKey: ['plans', 'for', s.id], queryFn: () => listPlans(), staleTime: 60_000 });
  const [key] = useState(newKey);
  const [periods, setPeriods] = useState('1');
  const [planId, setPlanId] = useState('');
  const [payWith, setPayWith] = useState<'' | 'BALANCE'>('');
  const [allowDebt, setAllowDebt] = useState(false);
  const n = parseInteger(periods);
  const valid = n >= 1 && n <= 24;
  const save = useMutation({
    mutationFn: () => renewSubscriber(s.id, { periods: n, planId: planId || undefined, payWith: payWith || undefined, allowDebt: payWith === 'BALANCE' ? allowDebt : undefined }, key),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscriber', s.id] });
      void qc.invalidateQueries({ queryKey: ['subscribers'] });
      onClose();
    },
  });
  return (
    <Modal title={t('renew')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
        <TextField label={t('periods')} hint={t('periodsHint')} inputMode="numeric" ltr value={periods} onChange={(e) => setPeriods(e.target.value)} error={valid ? null : t('invalid')} />
        <SelectField label={t('plan')} value={planId} onChange={(e) => setPlanId(e.target.value)}>
          <option value="">{t('samePlan', { plan: s.planName ?? '—' })}</option>
          {plans.data?.filter((p) => p.isActive && p.id !== s.planId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </SelectField>
        <SelectField label={t('payWith')} value={payWith} onChange={(e) => setPayWith(e.target.value as '' | 'BALANCE')}>
          <option value="">{t('payDirect')}</option>
          <option value="BALANCE">{t('payBalance')}</option>
        </SelectField>
        {payWith === 'BALANCE' && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={allowDebt} onChange={(e) => setAllowDebt(e.target.checked)} className="h-5 w-5" />
            {t('allowDebt')}
          </label>
        )}
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!valid || save.isPending}>{t('renew')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function BuyAddOnModal({ s, onClose }: { s: SubscriberDetail; onClose: () => void }) {
  const t = useTranslations('Admin.subscribers');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['addons', 'buy'], queryFn: () => listAddOns(), staleTime: 60_000 });
  const [key] = useState(newKey);
  const [addOnId, setAddOnId] = useState('');
  const [payWith, setPayWith] = useState<'' | 'BALANCE'>('');
  const [allowDebt, setAllowDebt] = useState(false);
  const save = useMutation({
    mutationFn: () => buyAddOn(s.id, { addOnId, payWith: payWith || undefined, allowDebt: payWith === 'BALANCE' ? allowDebt : undefined }, key),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscriber', s.id] });
      void qc.invalidateQueries({ queryKey: ['subscribers'] });
      onClose();
    },
  });
  return (
    <Modal title={t('buyAddOn')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (addOnId) save.mutate(); }}>
        <SelectField label={t('addOn')} value={addOnId} onChange={(e) => setAddOnId(e.target.value)}>
          <option value="">{t('pickAddOn')}</option>
          {list.data?.filter((a) => a.isActive).map((a) => <option key={a.id} value={a.id}>{a.name} · {a.price}</option>)}
        </SelectField>
        <SelectField label={t('payWith')} value={payWith} onChange={(e) => setPayWith(e.target.value as '' | 'BALANCE')}>
          <option value="">{t('payDirect')}</option>
          <option value="BALANCE">{t('payBalance')}</option>
        </SelectField>
        {payWith === 'BALANCE' && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={allowDebt} onChange={(e) => setAllowDebt(e.target.checked)} className="h-5 w-5" />
            {t('allowDebt')}
          </label>
        )}
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!addOnId || save.isPending}>{t('buyAddOn')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function TopUpModal({ s, onClose }: { s: SubscriberDetail; onClose: () => void }) {
  const t = useTranslations('Admin.subscribers');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const [key] = useState(newKey);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'CASH' | 'TRANSFER'>('CASH');
  const parsed = parseAmount(amount);
  const save = useMutation({
    mutationFn: () => topUpSubscriber(s.id, { amount: parsed!, method }, key),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscriber', s.id] });
      void qc.invalidateQueries({ queryKey: ['subscribers'] });
      onClose();
    },
  });
  return (
    <Modal title={t('topUp')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (parsed) save.mutate(); }}>
        <TextField label={t('amount')} hint="SDG" inputMode="decimal" ltr value={amount} onChange={(e) => setAmount(cleanAmountInput(e.target.value))} />
        <SelectField label={t('method')} value={method} onChange={(e) => setMethod(e.target.value as 'CASH' | 'TRANSFER')}>
          <option value="CASH">{t('cash')}</option>
          <option value="TRANSFER">{t('transfer')}</option>
        </SelectField>
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!parsed || save.isPending}>{t('topUp')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function PasswordModal({ s, onClose }: { s: SubscriberDetail; onClose: () => void }) {
  const t = useTranslations('Admin.subscribers');
  const tc = useTranslations('Admin');
  const save = useMutation({ mutationFn: () => resetSubscriberPassword(s.id) });
  return (
    <Modal title={t('resetPassword')} onClose={onClose} closeLabel={tc('actions.close')}>
      <div className="flex flex-col gap-3">
        {save.data ? (
          <>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
              <bdi dir="ltr" className="font-mono text-lg font-semibold">{save.data.password}</bdi>
              <CopyButton value={save.data.password} />
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('passwordOnce')}</p>
          </>
        ) : (
          <p className="text-sm">{t('resetPasswordBody')}</p>
        )}
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.close')}</Button>
          {!save.data && <Button onClick={() => save.mutate()} disabled={save.isPending}>{t('resetPassword')}</Button>}
        </div>
      </div>
    </Modal>
  );
}

function EditModal({ s, onClose }: { s: SubscriberDetail; onClose: () => void }) {
  const t = useTranslations('Admin.subscribers');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const groups = useQuery({ queryKey: ['groups', s.id], queryFn: () => listGroups(), staleTime: 60_000 });
  const [f, setF] = useState({ fullName: s.fullName, phone: s.phone ?? '', address: s.address ?? '', notes: s.notes ?? '', autoRenew: s.autoRenew, groupId: s.groupId ?? '' });
  const save = useMutation({
    mutationFn: () => updateSubscriber(s.id, { fullName: f.fullName.trim(), phone: f.phone.trim() || null, address: f.address.trim() || null, notes: f.notes.trim() || null, autoRenew: f.autoRenew, groupId: f.groupId || null }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscriber', s.id] });
      void qc.invalidateQueries({ queryKey: ['subscribers'] });
      onClose();
    },
  });
  return (
    <Modal title={t('edit')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (f.fullName.trim()) save.mutate(); }}>
        <TextField label={t('fullName')} value={f.fullName} maxLength={120} onChange={(e) => setF({ ...f, fullName: e.target.value })} />
        <TextField label={t('phone')} ltr inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <TextField label={t('address')} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        <TextField label={t('notes')} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        <SelectField label={t('group')} value={f.groupId} onChange={(e) => setF({ ...f, groupId: e.target.value })}>
          <option value="">{t('noGroup')}</option>
          {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </SelectField>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={f.autoRenew} onChange={(e) => setF({ ...f, autoRenew: e.target.checked })} className="h-5 w-5" />
          {t('autoRenew')}
        </label>
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!f.fullName.trim() || save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Confirm({ title, body, action, danger, run, onClose }: { title: string; body: string; action: string; danger?: boolean; run: () => Promise<unknown>; onClose: () => void }) {
  const tc = useTranslations('Admin');
  const go = useMutation({ mutationFn: run, onSuccess: onClose });
  return (
    <Modal title={title} onClose={onClose} closeLabel={tc('actions.close')}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">{body}</p>
        <InlineError error={go.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={() => go.mutate()} disabled={go.isPending}>{action}</Button>
        </div>
      </div>
    </Modal>
  );
}

// ---- history

function UsageChart({ days }: { days: UsageDay[] }) {
  const t = useTranslations('Admin.subscribers');
  const locale = useLocale();
  const bytes = useBytes();
  const max = Math.max(1, ...days.map((d) => d.inputOctets + d.outputOctets));
  return (
    <div className="flex h-32 items-end gap-px" role="img" aria-label={t('usageChart')}>
      {days.map((d) => {
        const total = d.inputOctets + d.outputOctets;
        return (
          <div key={d.day} className="flex h-full flex-1 flex-col justify-end" title={`${formatDay(d.day, locale)}: ${t('download')} ${bytes(d.outputOctets)}, ${t('upload')} ${bytes(d.inputOctets)}`}>
            <div className="bg-emerald-600" style={{ height: `${(d.outputOctets / max) * 100}%` }} />
            <div className="bg-sky-500" style={{ height: `${(d.inputOctets / max) * 100}%` }} />
            {total === 0 && <div className="h-px bg-zinc-300 dark:bg-zinc-700" />}
          </div>
        );
      })}
    </div>
  );
}

function UsageHistorySection({ id }: { id: string }) {
  const t = useTranslations('Admin.subscribers');
  const locale = useLocale();
  const bytes = useBytes();
  const [range, setRange] = useState(30);
  const to = khartoumDay();
  const from = addDays(to, -(range - 1));
  const q = useQuery({ queryKey: ['subscriber', id, 'usage', from, to], queryFn: () => getUsageHistory(id, from, to) });
  return (
    <Section
      title={t('usage')}
      actions={
        <select aria-label={t('range')} value={range} onChange={(e) => setRange(Number(e.target.value))} className="min-h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm dark:border-zinc-700 dark:bg-zinc-900">
          {[7, 30, 90].map((d) => <option key={d} value={d}>{t('lastDays', { count: d })}</option>)}
        </select>
      }
    >
      {q.isPending && <LoadingBlock rows={1} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && (
        <Card className="flex flex-col gap-3">
          <UsageChart days={q.data.days} />
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fact label={t('download')}>{bytes(q.data.totals.outputOctets)}</Fact>
            <Fact label={t('upload')}>{bytes(q.data.totals.inputOctets)}</Fact>
            <Fact label={t('perDay')}>{bytes(q.data.totals.averageBytesPerDay)}</Fact>
            <Fact label={t('busiest')}>{q.data.totals.busiestDay ? `${formatDay(q.data.totals.busiestDay.day, locale)} · ${bytes(q.data.totals.busiestDay.bytes)}` : '—'}</Fact>
          </dl>
        </Card>
      )}
    </Section>
  );
}

function SessionsSection({ id, username }: { id: string; username: string }) {
  const t = useTranslations('Admin.subscribers');
  const locale = useLocale();
  const bytes = useBytes();
  const q = useInfiniteQuery({
    queryKey: ['subscriber', id, 'sessions'],
    queryFn: ({ pageParam }) => listSubscriberSessions(id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const exp = useMutation({ mutationFn: () => exportSubscriberSessions(id), onSuccess: (r) => downloadBlob(r.filename || `${username}-sessions.csv`, r.blob) });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Section title={t('sessions')} actions={<Button variant="secondary" onClick={() => exp.mutate()} disabled={exp.isPending}>{t('exportCsv')}</Button>}>
      <InlineError error={exp.error} />
      {q.isPending && <LoadingBlock rows={2} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('noSessions')}</p>}
      <ul className="flex flex-col gap-2">
        {items.map((x) => (
          <li key={x.id}>
            <Card className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <p className="font-medium">{formatDateTime(x.startedAt, locale)}{x.stoppedAt ? ` → ${formatDateTime(x.stoppedAt, locale)}` : ` · ${t('stillOnline')}`}</p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  {x.device ?? '—'} · <bdi dir="ltr">{x.ip ?? '—'}</bdi>
                </p>
              </div>
              <p className="text-end text-zinc-700 dark:text-zinc-300">
                {x.seconds !== null && <span>{formatSeconds(x.seconds)} · </span>}↓ {bytes(x.outputOctets ?? 0)} ↑ {bytes(x.inputOctets ?? 0)}
              </p>
            </Card>
          </li>
        ))}
      </ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
    </Section>
  );
}

function LedgerSection({ id }: { id: string }) {
  const t = useTranslations('Admin.subscribers');
  const locale = useLocale();
  const q = useInfiniteQuery({
    queryKey: ['subscriber', id, 'ledger'],
    queryFn: ({ pageParam }) => getSubscriberLedger(id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Section title={t('ledger')}>
      {q.isPending && <LoadingBlock rows={1} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('noLedger')}</p>}
      <ul className="flex flex-col gap-2">
        {items.map((e) => (
          <li key={e.id}>
            <Card className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <p className="font-medium">{t(`entry.${e.kind}` as 'entry.TOPUP')}</p>
                <p className="text-zinc-600 dark:text-zinc-400">{formatDateTime(e.createdAt, locale)}{e.note ? ` · ${e.note}` : ''}</p>
              </div>
              <div className="text-end">
                <p className={Number(e.amount) < 0 ? 'font-semibold text-red-700 dark:text-red-400' : 'font-semibold text-emerald-800 dark:text-emerald-300'}>{formatMoney(e.amount, locale)}</p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('balanceAfter')} {formatMoney(e.balanceAfter, locale)}</p>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
    </Section>
  );
}

function RenewalsSection({ s }: { s: SubscriberDetail }) {
  const t = useTranslations('Admin.subscribers');
  const locale = useLocale();
  const qc = useQueryClient();
  const [refunding, setRefunding] = useState<string | null>(null);
  if (s.renewals.length === 0) return null;
  return (
    <Section title={t('renewals')}>
      <ul className="flex flex-col gap-2">
        {s.renewals.map((r, i) => (
          <li key={r.transactionId}>
            <Card className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <p className="font-medium">
                  {formatMoney(r.amount, locale)} · {t('periodsCount', { count: r.periods })}
                  {r.planCode && <> · <bdi dir="ltr">{r.planCode}</bdi></>}
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">{formatDateTime(r.at, locale)}{r.expiresAt ? ` → ${formatDateTime(r.expiresAt, locale)}` : ''}</p>
              </div>
              {i === 0 && <Button variant="secondary" onClick={() => setRefunding(r.transactionId)}>{t('refund')}</Button>}
            </Card>
            {refunding === r.transactionId && (
              <Confirm
                title={t('refundTitle')}
                body={t('refundBody', { amount: formatMoney(r.amount, locale) })}
                action={t('refund')}
                danger
                run={async () => {
                  await refundSubscriberCharge(s.id, r.transactionId);
                  void qc.invalidateQueries({ queryKey: ['subscriber', s.id] });
                  void qc.invalidateQueries({ queryKey: ['subscribers'] });
                }}
                onClose={() => setRefunding(null)}
              />
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ---- the screen

type Dialog = null | 'renew' | 'topUp' | 'password' | 'edit' | 'disable' | 'enable' | 'disconnect' | 'addon';

export function SubscriberDetailScreen({ id }: { id: string }) {
  const t = useTranslations('Admin.subscribers');
  const locale = useLocale();
  const qc = useQueryClient();
  const [dialog, setDialog] = useState<Dialog>(null);
  const q = useQuery({ queryKey: ['subscriber', id], queryFn: () => getSubscriber(id) });
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['subscriber', id] });
    await qc.invalidateQueries({ queryKey: ['subscribers'] });
  };
  const s = q.data;
  const close = () => setDialog(null);
  return (
    <>
      <Link href="/subscribers" className="self-start text-sm text-emerald-800 underline dark:text-emerald-300">{t('back')}</Link>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {s && (
        <>
          <PageHeader
            title={s.fullName}
            subtitle={s.username}
            actions={
              <>
                <Button onClick={() => setDialog('renew')} disabled={s.status === 'DISABLED'}>{t('renew')}</Button>
                <Button variant="secondary" onClick={() => setDialog('topUp')}>{t('topUp')}</Button>
                <Button variant="secondary" onClick={() => setDialog('addon')} disabled={s.status === 'DISABLED'}>{t('buyAddOn')}</Button>
                <Button variant="secondary" onClick={() => setDialog('edit')}>{t('edit')}</Button>
              </>
            }
          />
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[s.status]}>{t(`status.${s.status}`)}</Badge>
            {s.status === 'DISABLED' && s.disabledReason === 'DEBT' && <Badge tone="bad">{t('suspendedForDebt')}</Badge>}
            {s.online && <Badge tone="good">{t('online')}</Badge>}
            {s.throttled && <Badge tone="warn">{t('throttled')}</Badge>}
            {s.autoRenew && <Badge tone="neutral">{t('autoRenewOn')}</Badge>}
            {s.autoRenewError && <Badge tone="warn">{t(`autoRenewError.${s.autoRenewError}` as 'autoRenewError.ERROR')}</Badge>}
          </div>
          <Card>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Fact label={t('plan')}>{s.planName ?? '—'}</Fact>
              <Fact label={t('expires')}>{s.expiresAt ? <>{formatDateTime(s.expiresAt, locale)} · <DaysLeft days={s.daysLeft} /></> : t('neverPaid')}</Fact>
              <Fact label={t('balance')}>
                <span className={Number(s.balance) < 0 ? 'text-red-700 dark:text-red-400' : undefined}>{formatMoney(s.balance, locale)}</span>
              </Fact>
              <Fact label={t('phone')}>{s.phone ? <bdi dir="ltr">{s.phone}</bdi> : '—'}</Fact>
              <Fact label={t('address')}>{s.address ?? '—'}</Fact>
              <Fact label={t('reseller')}>{s.resellerName ?? t('provider')}</Fact>
              <Fact label={t('group')}>{s.groupName ?? '—'}</Fact>
              <Fact label={t('staticIp')}>{s.staticIp ? <bdi dir="ltr">{s.staticIp}</bdi> : '—'}</Fact>
              <Fact label={t('mac')}>{s.boundMac ? <bdi dir="ltr">{s.boundMac}</bdi> : '—'}</Fact>
            </dl>
            {s.notes && <p className="mt-3 border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800">{s.notes}</p>}
          </Card>
          {s.quota && (
            <Section title={t('quota')}>
              <Card><QuotaBar quota={s.quota} /></Card>
            </Section>
          )}
          <div className="flex flex-wrap gap-2">
            {s.online && <Button variant="secondary" onClick={() => setDialog('disconnect')}>{t('disconnect')}</Button>}
            <Button variant="secondary" onClick={() => setDialog('password')}>{t('resetPassword')}</Button>
            {s.status === 'DISABLED' ? (
              <Button variant="secondary" onClick={() => setDialog('enable')}>{t('enable')}</Button>
            ) : (
              <Button variant="danger" onClick={() => setDialog('disable')}>{t('disable')}</Button>
            )}
          </div>
          <UsageHistorySection id={id} />
          <RenewalsSection s={s} />
          <ExtensionsSection id={id} disabled={s.status === 'DISABLED'} />
          <SessionsSection id={id} username={s.username} />
          <LedgerSection id={id} />
          {dialog === 'renew' && <RenewModal s={s} onClose={close} />}
          {dialog === 'addon' && <BuyAddOnModal s={s} onClose={close} />}
          {dialog === 'topUp' && <TopUpModal s={s} onClose={close} />}
          {dialog === 'password' && <PasswordModal s={s} onClose={close} />}
          {dialog === 'edit' && <EditModal s={s} onClose={close} />}
          {dialog === 'disable' && <Confirm title={t('disable')} body={t('disableBody')} action={t('disable')} danger run={async () => { await disableSubscriber(id); await refresh(); }} onClose={close} />}
          {dialog === 'enable' && <Confirm title={t('enable')} body={t('enableBody')} action={t('enable')} run={async () => { await enableSubscriber(id); await refresh(); }} onClose={close} />}
          {dialog === 'disconnect' && <Confirm title={t('disconnect')} body={t('disconnectBody')} action={t('disconnect')} run={async () => { await disconnectSubscriber(id); await refresh(); }} onClose={close} />}
        </>
      )}
    </>
  );
}
