'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '@/i18n/navigation';
import { bulkSubscribers, createSubscriber, getSubscriberSummary, listGroups, listPlans, listSubscribers, type SubscriberFilter } from '@/lib/admin-api';
import type { BulkAction, BulkResult, Subscriber, SubscriberCreated, SubscriberStatus } from '@/lib/admin-types';
import { isKnownCode } from '@/lib/error-codes';
import { SUBSCRIBER_STATUSES } from '@/lib/admin-types';
import { formatMoney } from '@/lib/format';
import { formatDateTime } from '@/lib/khartoum';
import { newKey } from '@/lib/pos-pending';
import { CopyButton } from '@/components/portal/copy-button';
import { Modal } from '@/components/ui/modal';
import { LoadMore } from '@/components/ui/load-more';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

export const STATUS_TONE: Record<SubscriberStatus, 'good' | 'neutral' | 'warn' | 'bad'> = { ACTIVE: 'good', PENDING: 'neutral', EXPIRED: 'warn', DISABLED: 'bad' };

/** "3 days left", "ended 2 days ago", "today" from the API's whole-day count. */
export function DaysLeft({ days }: { days: number | null }) {
  const t = useTranslations('Admin.subscribers');
  if (days === null) return <>{t('neverPaid')}</>;
  if (days === 0) return <>{t('lastDay')}</>;
  return <>{days > 0 ? t('daysLeft', { count: days }) : t('endedDaysAgo', { count: -days })}</>;
}

function Tile({ label, value, active, onClick }: { label: string; value: string | number; active?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-16 rounded-2xl border p-3 text-start transition ${active ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950' : 'border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800'}`}
    >
      <span className="block text-xs text-zinc-600 dark:text-zinc-400">{label}</span>
      <span className="block text-xl font-semibold">{value}</span>
    </button>
  );
}

function CreateForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Admin.subscribers');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const plans = useQuery({ queryKey: ['plans', tenantId], queryFn: () => listPlans(tenantId) });
  const [key] = useState(newKey);
  const [f, setF] = useState({ username: '', fullName: '', planId: '', phone: '', service: 'PPPOE' as 'PPPOE' | 'HOTSPOT', activate: true });
  const [created, setCreated] = useState<SubscriberCreated | null>(null);
  const valid = /^[a-z0-9._-]{3,40}$/.test(f.username) && f.fullName.trim().length > 0 && !!f.planId;
  const save = useMutation({
    mutationFn: () => createSubscriber({ username: f.username, fullName: f.fullName.trim(), planId: f.planId, service: f.service, phone: f.phone.trim() || undefined, activate: f.activate, tenantId }, key),
    onSuccess: (r) => {
      setCreated(r);
      void qc.invalidateQueries({ queryKey: ['subscribers'] });
    },
  });
  if (created) {
    return (
      <Modal title={t('createdTitle')} onClose={onClose} closeLabel={tc('actions.close')}>
        <div className="flex flex-col gap-3">
          <p className="text-sm">{t('createdBody', { name: created.subscriber.fullName })}</p>
          <Card className="flex flex-col gap-2">
            <p className="text-sm">
              {t('username')}: <bdi dir="ltr" className="font-mono font-semibold">{created.subscriber.username}</bdi>
            </p>
            {created.password && (
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm">
                  {t('password')}: <bdi dir="ltr" className="font-mono text-lg font-semibold">{created.password}</bdi>
                </p>
                <CopyButton value={created.password} />
              </div>
            )}
          </Card>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('passwordOnce')}</p>
          <div className="flex justify-end gap-2">
            <Link href={`/subscribers/${created.subscriber.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-zinc-300 px-4 text-sm font-semibold dark:border-zinc-700">
              {t('open')}
            </Link>
            <Button onClick={onClose}>{tc('actions.close')}</Button>
          </div>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title={t('create')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) save.mutate();
        }}
      >
        <TextField label={t('username')} hint={t('usernameHint')} ltr value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40) })} />
        <TextField label={t('fullName')} value={f.fullName} maxLength={120} onChange={(e) => setF({ ...f, fullName: e.target.value })} />
        <SelectField label={t('plan')} value={f.planId} onChange={(e) => setF({ ...f, planId: e.target.value })}>
          <option value="">{t('choosePlan')}</option>
          {plans.data?.filter((p) => p.isActive).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </SelectField>
        <TextField label={t('phone')} ltr inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <SelectField label={t('service')} value={f.service} onChange={(e) => setF({ ...f, service: e.target.value as 'PPPOE' | 'HOTSPOT' })}>
          <option value="PPPOE">PPPoE</option>
          <option value="HOTSPOT">Hotspot</option>
        </SelectField>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={f.activate} onChange={(e) => setF({ ...f, activate: e.target.checked })} className="h-5 w-5" />
          {t('activateNow')}
        </label>
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!valid || save.isPending}>{t('create')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Row({ s, selected, onToggle }: { s: Subscriber; selected: boolean; onToggle: () => void }) {
  const t = useTranslations('Admin.subscribers');
  const locale = useLocale();
  const debt = Number(s.balance) < 0;
  return (
    <li className="flex items-center gap-2">
      <input type="checkbox" checked={selected} onChange={onToggle} aria-label={t('select', { name: s.fullName })} className="h-5 w-5 shrink-0" />
      <Link href={`/subscribers/${s.id}`} className="block min-w-0 flex-1 rounded-2xl focus-visible:outline-2 focus-visible:outline-emerald-600">
        <Card className="flex flex-wrap items-center justify-between gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-800">
          <div className="min-w-0">
            <p className="truncate font-semibold">
              {s.fullName} <bdi dir="ltr" className="font-mono text-sm text-zinc-500">{s.username}</bdi>
            </p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {s.planName ?? '—'} · {s.expiresAt ? formatDateTime(s.expiresAt, locale) : t('neverPaid')}
              {s.expiresAt && <> · <DaysLeft days={s.daysLeft} /></>}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {s.online && <Badge tone="good">{t('online')}</Badge>}
            {debt && <Badge tone="bad">{t('owes', { amount: formatMoney(String(Math.abs(Number(s.balance))), locale) })}</Badge>}
            <Badge tone={STATUS_TONE[s.status]}>{t(`status.${s.status}`)}</Badge>
          </div>
        </Card>
      </Link>
    </li>
  );
}

const BULK: { action: BulkAction; danger?: boolean }[] = [{ action: 'renew' }, { action: 'disconnect' }, { action: 'enable' }, { action: 'disable', danger: true }, { action: 'delete', danger: true }];

/** What a bulk action did, one line per customer that was refused. */
function BulkReport({ r, onClose }: { r: BulkResult; onClose: () => void }) {
  const t = useTranslations('Admin.subscribers.bulk');
  const te = useTranslations('Admin.errors.code');
  const tc = useTranslations('Admin');
  const bad = r.results.filter((x) => !x.ok);
  return (
    <Modal title={t('doneTitle')} onClose={onClose} closeLabel={tc('actions.close')}>
      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium">{t('summary', { ok: r.succeeded, failed: r.failed })}</p>
        {bad.length > 0 && (
          <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto text-sm">
            {bad.map((x) => (
              <li key={x.id}>
                <bdi dir="ltr" className="font-mono">{x.username ?? x.id}</bdi>: {x.code && isKnownCode(x.code) ? te(x.code) : (x.message ?? x.code ?? '—')}
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end"><Button onClick={onClose}>{tc('actions.close')}</Button></div>
      </div>
    </Modal>
  );
}

function BulkBar({ ids, tenantId, onDone }: { ids: string[]; tenantId: string | undefined; onDone: () => void }) {
  const t = useTranslations('Admin.subscribers.bulk');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const [asking, setAsking] = useState<BulkAction | null>(null);
  const [report, setReport] = useState<BulkResult | null>(null);
  const [key, setKey] = useState(newKey);
  const run = useMutation({
    mutationFn: (action: BulkAction) => bulkSubscribers(action, ids, key, { periods: action === 'renew' ? 1 : undefined, tenantId }),
    onSuccess: (r) => {
      setAsking(null);
      setReport(r);
      setKey(newKey());
      void qc.invalidateQueries({ queryKey: ['subscribers'] });
    },
  });
  return (
    <>
      <Card className="sticky bottom-2 z-20 flex flex-wrap items-center justify-between gap-2 border-emerald-600 shadow-lg">
        <p className="text-sm font-semibold">{t('selected', { count: ids.length })}</p>
        <div className="flex flex-wrap gap-2">
          {BULK.map((b) => <Button key={b.action} variant={b.danger ? 'danger' : 'secondary'} onClick={() => setAsking(b.action)}>{t(`action.${b.action}`)}</Button>)}
          <Button variant="ghost" onClick={onDone}>{t('clear')}</Button>
        </div>
      </Card>
      {asking && (
        <Modal title={t(`action.${asking}`)} onClose={() => setAsking(null)} closeLabel={tc('actions.close')}>
          <div className="flex flex-col gap-4">
            <p className="text-sm">{t(`ask.${asking}`, { count: ids.length })}</p>
            <InlineError error={run.error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAsking(null)}>{tc('actions.cancel')}</Button>
              <Button variant={asking === 'delete' || asking === 'disable' ? 'danger' : 'primary'} onClick={() => run.mutate(asking)} disabled={run.isPending}>{t(`action.${asking}`)}</Button>
            </div>
          </div>
        </Modal>
      )}
      {report && <BulkReport r={report} onClose={() => { setReport(null); onDone(); }} />}
    </>
  );
}

function Subscribers() {
  const t = useTranslations('Admin.subscribers');
  const locale = useLocale();
  const { tenantId } = useScope();
  const [creating, setCreating] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<SubscriberStatus | ''>('');
  const [planId, setPlanId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [quick, setQuick] = useState<'' | 'online' | 'debtors' | 'expiring'>('');
  const filter: SubscriberFilter = {
    tenantId,
    q: search.trim() || undefined,
    status: status || undefined,
    planId: planId || undefined,
    groupId: groupId && groupId !== 'none' ? groupId : undefined,
    ungrouped: groupId === 'none' ? true : undefined,
    online: quick === 'online' ? true : undefined,
    debtors: quick === 'debtors' ? true : undefined,
    expiringInDays: quick === 'expiring' ? 3 : undefined,
  };
  const summary = useQuery({ queryKey: ['subscribers', 'summary', tenantId], queryFn: () => getSubscriberSummary(tenantId) });
  const plans = useQuery({ queryKey: ['plans', tenantId], queryFn: () => listPlans(tenantId), staleTime: 60_000 });
  const groups = useQuery({ queryKey: ['groups', tenantId], queryFn: () => listGroups(tenantId), staleTime: 60_000 });
  const q = useInfiniteQuery({
    queryKey: ['subscribers', 'list', filter],
    queryFn: ({ pageParam }) => listSubscribers(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const s = summary.data;
  const pick = (k: typeof quick) => setQuick((cur) => (cur === k ? '' : k));
  return (
    <>
      <PageHeader
        title={t('title')}
        actions={
          <>
            <Link href="/subscribers/trash" className="inline-flex min-h-11 items-center rounded-xl border border-zinc-300 px-4 text-sm font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
              {t('trash')}
            </Link>
            <Link href="/subscribers/import" className="inline-flex min-h-11 items-center rounded-xl border border-zinc-300 px-4 text-sm font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
              {t('import')}
            </Link>
            <Button onClick={() => setCreating(true)}>{t('create')}</Button>
          </>
        }
      />
      {s && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Tile label={t('summary.total')} value={s.total} active={quick === '' && !status} onClick={() => { setQuick(''); setStatus(''); }} />
          <Tile label={t('summary.active')} value={s.active} active={status === 'ACTIVE'} onClick={() => setStatus((c) => (c === 'ACTIVE' ? '' : 'ACTIVE'))} />
          <Tile label={t('summary.online')} value={s.online} active={quick === 'online'} onClick={() => pick('online')} />
          <Tile label={t('summary.expiring')} value={s.expiringIn3Days} active={quick === 'expiring'} onClick={() => pick('expiring')} />
          <Tile label={t('summary.expired')} value={s.expired} active={status === 'EXPIRED'} onClick={() => setStatus((c) => (c === 'EXPIRED' ? '' : 'EXPIRED'))} />
          <Tile label={t('summary.debtors', { amount: formatMoney(s.totalDebt, locale) })} value={s.debtors} active={quick === 'debtors'} onClick={() => pick('debtors')} />
        </div>
      )}
      <Card className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <TextField label={t('search')} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('searchHint')} />
        <SelectField label={t('statusLabel')} value={status} onChange={(e) => setStatus(e.target.value as SubscriberStatus | '')}>
          <option value="">{t('all')}</option>
          {SUBSCRIBER_STATUSES.map((x) => <option key={x} value={x}>{t(`status.${x}`)}</option>)}
        </SelectField>
        <SelectField label={t('plan')} value={planId} onChange={(e) => setPlanId(e.target.value)}>
          <option value="">{t('all')}</option>
          {plans.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </SelectField>
        <SelectField label={t('group')} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
          <option value="">{t('all')}</option>
          <option value="none">{t('noGroup')}</option>
          {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </SelectField>
      </Card>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState title={t('empty')} hint={t('emptyHint')} action={<Button onClick={() => setCreating(true)}>{t('create')}</Button>} />}
      <ul className="flex flex-col gap-2">{items.map((x) => <Row key={x.id} s={x} selected={picked.includes(x.id)} onToggle={() => setPicked((p) => (p.includes(x.id) ? p.filter((i) => i !== x.id) : p.length >= 500 ? p : [...p, x.id]))} />)}</ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
      {picked.length > 0 && <BulkBar ids={picked} tenantId={tenantId} onDone={() => setPicked([])} />}
      {creating && <CreateForm onClose={() => setCreating(false)} />}
    </>
  );
}

export function SubscribersScreen() {
  return (
    <NeedsTenant>
      <Subscribers />
    </NeedsTenant>
  );
}
