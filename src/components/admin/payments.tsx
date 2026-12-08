'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { approveReceipt, fetchReceiptImage, listReceipts, listUsers, rejectReceipt, type ReceiptDecision } from '@/lib/admin-api';
import type { Check, Receipt } from '@/lib/admin-types';
import { formatMoney, isolateLtr } from '@/lib/format';
import { formatDateTime } from '@/lib/khartoum';
import { Modal } from '@/components/ui/modal';
import { LoadMore } from '@/components/ui/load-more';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, Field, TextField, cx } from '@/components/ui/ui';
import { cleanTrxInput } from '@/lib/trx';
import { useScope } from './auth';
import { ProviderPaymentsQueue } from './provider-payments';
import { NeedsTenant } from './shell';

type Decision = ReceiptDecision;
const TABS: Decision[] = ['PENDING', 'APPROVED', 'REJECTED', 'ALL'];

const TONE = { pass: 'good', fail: 'bad', unverified: 'warn' } as const;

function Checks({ checks }: { checks: Check[] | null }) {
  const t = useTranslations('Admin.payments');
  if (!checks?.length) return <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('noChecks')}</p>;
  return (
    <ul className="flex flex-col gap-1.5">
      {checks.map((c) => (
        <li key={c.code} className="flex flex-wrap items-center gap-2 text-sm">
          <Badge tone={TONE[c.result]}>{t(`result.${c.result}`)}</Badge>
          <span className="font-medium">{t.has(`check.${c.code}`) ? t(`check.${c.code}` as 'check.amount_exact') : c.code}</span>
        </li>
      ))}
    </ul>
  );
}

function ReceiptImage({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useTranslations('Admin');
  const img = useQuery({ queryKey: ['receipt-image', id], queryFn: () => fetchReceiptImage(id), staleTime: Infinity, gcTime: 0 });
  useEffect(() => () => { if (img.data) URL.revokeObjectURL(img.data); }, [img.data]);
  return (
    <Modal title={t('payments.image')} onClose={onClose} closeLabel={t('actions.close')}>
      {img.isPending && <LoadingBlock rows={1} />}
      {img.error && <ErrorState error={img.error} onRetry={() => void img.refetch()} />}
      {/* eslint-disable-next-line @next/next/no-img-element -- a blob URL of a private image: nothing to optimise or cache */}
      {img.data && <img src={img.data} alt={t('payments.imageAlt')} className="max-h-[70vh] w-full rounded-xl object-contain" />}
    </Modal>
  );
}

function Dialog({ receipt, mode, onClose }: { receipt: Receipt; mode: 'approve' | 'reject'; onClose: () => void }) {
  const t = useTranslations('Admin');
  const locale = useLocale();
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const done = () => {
    void qc.invalidateQueries({ queryKey: ['receipts'] });
    void qc.invalidateQueries({ queryKey: ['summary'] });
    onClose();
  };
  const approve = useMutation({ mutationFn: () => approveReceipt(receipt.id), onSuccess: done });
  const reject = useMutation({ mutationFn: () => rejectReceipt(receipt.id, reason.trim()), onSuccess: done });
  const m = mode === 'approve' ? approve : reject;
  const tooShort = mode === 'reject' && reason.trim().length < 3;
  return (
    <Modal title={mode === 'approve' ? t('payments.approveTitle') : t('payments.rejectTitle')} onClose={onClose} closeLabel={t('actions.close')}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!tooShort) m.mutate();
        }}
      >
        <p className="text-sm">{t(mode === 'approve' ? 'payments.approveBody' : 'payments.rejectBody', { amount: formatMoney(receipt.reference.amount, locale), code: isolateLtr(receipt.reference.code) })}</p>
        {mode === 'reject' && (
          <Field label={t('payments.reason')} hint={t('payments.reasonHint')}>
            {(id, d) => <textarea id={id} aria-describedby={d} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={3} className="w-full rounded-xl border border-zinc-300 bg-white p-3 text-base dark:border-zinc-700 dark:bg-zinc-900" />}
          </Field>
        )}
        <InlineError error={m.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" variant={mode === 'approve' ? 'primary' : 'danger'} disabled={m.isPending || tooShort}>
            {mode === 'approve' ? t('payments.approve') : t('payments.reject')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ReceiptCard({ r, canDecide, reviewer }: { r: Receipt; canDecide: boolean; reviewer: (id: string | null) => string | null }) {
  const t = useTranslations('Admin.payments');
  const locale = useLocale();
  const [view, setView] = useState(false);
  const [mode, setMode] = useState<'approve' | 'reject' | null>(null);
  const p = r.parsed;
  const read = p?.trxId ?? null;
  const mismatch = read !== null && read !== r.claimedTrxId;
  const readAmount = p?.amountMinor == null ? null : (p.amountMinor / 100).toFixed(2);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-lg font-semibold">{formatMoney(r.reference.amount, locale)}</p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {t('reference')}: <bdi dir="ltr" className="font-mono">{r.reference.code}</bdi>
          </p>
        </div>
        <div className="text-end text-sm text-zinc-600 dark:text-zinc-400">
          <p>{formatDateTime(r.uploadedAt, locale)}</p>
          {r.decision !== 'PENDING' && <Badge tone={r.decision === 'APPROVED' ? 'good' : 'bad'}>{t(`decision.${r.decision}`)}</Badge>}
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-zinc-600 dark:text-zinc-400">{t('typedTrx')}</dt>
        <dd className="font-mono"><bdi dir="ltr">{r.claimedTrxId}</bdi></dd>
        <dt className="text-zinc-600 dark:text-zinc-400">{t('ocrTrx')}</dt>
        <dd className={cx('font-mono', mismatch && 'font-bold text-red-700 dark:text-red-400')}><bdi dir="ltr">{read ?? t('notRead')}</bdi></dd>
        <dt className="text-zinc-600 dark:text-zinc-400">{t('ocrAmount')}</dt>
        <dd className={cx(!!readAmount && readAmount !== Number(r.reference.amount).toFixed(2) && 'font-bold text-red-700 dark:text-red-400')}>{readAmount ? formatMoney(readAmount, locale) : t('notRead')}</dd>
        <dt className="text-zinc-600 dark:text-zinc-400">{t('ocrWhen')}</dt>
        <dd><bdi dir="ltr">{p?.localDate ? `${p.localDate} ${p.localTime ?? ''}` : t('notRead')}</bdi></dd>
        <dt className="text-zinc-600 dark:text-zinc-400">{t('plan')}</dt>
        <dd>{r.plan ? <><bdi dir="ltr">{r.plan.code}</bdi> {r.plan.name}</> : t('noPlan')}</dd>
        <dt className="text-zinc-600 dark:text-zinc-400">{t('device')}</dt>
        <dd className="font-mono"><bdi dir="ltr">{r.customerMac ?? '—'}</bdi></dd>
        <dt className="text-zinc-600 dark:text-zinc-400">{t('ocrTo')}</dt>
        <dd className="font-mono"><bdi dir="ltr">{p?.toAccount ?? t('notRead')}</bdi></dd>
      </dl>
      {mismatch && <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400">{t('mismatch')}</p>}
      <Checks checks={r.checks} />
      {r.rejectReason && <p className="text-sm">{t('rejectedBecause')}: {r.rejectReason}</p>}
      {r.reviewedAt && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400" data-testid="reviewed">
          {t('reviewedBy', { who: reviewer(r.reviewedBy) ?? '—', when: formatDateTime(r.reviewedAt, locale) })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setView(true)}>
          {t('viewImage')}
        </Button>
        {canDecide && r.decision === 'PENDING' && (
          <>
            <Button onClick={() => setMode('approve')}>{t('approve')}</Button>
            <Button variant="danger" onClick={() => setMode('reject')}>
              {t('reject')}
            </Button>
          </>
        )}
      </div>
      {view && <ReceiptImage id={r.id} onClose={() => setView(false)} />}
      {mode && <Dialog receipt={r} mode={mode} onClose={() => setMode(null)} />}
    </Card>
  );
}

function Queue() {
  const t = useTranslations('Admin.payments');
  const { tenantId } = useScope();
  const [tab, setTab] = useState<Decision>('PENDING');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [trx, setTrx] = useState('');
  // The search only runs on a whole 11-digit number (Arabic digits are converted as it is typed).
  const trxId = trx.length === 11 ? trx : undefined;
  const rangeOk = !from || !to || from <= to;
  const filter = { tenantId, from: from || undefined, to: to || undefined, trxId };
  const users = useQuery({ queryKey: ['users', tenantId], queryFn: () => listUsers(tenantId), staleTime: 5 * 60_000 });
  // An e-mail address keeps reading left to right inside an Arabic sentence.
  const reviewer = (id: string | null) => (id === null ? null : id === 'system' ? t('automatic') : isolateLtr(users.data?.find((u) => u.id === id)?.email ?? id));
  const q = useInfiniteQuery({
    queryKey: ['receipts', tab, filter],
    queryFn: ({ pageParam }) => listReceipts(tab, filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
    refetchInterval: tab === 'PENDING' ? 30_000 : false,
    enabled: rangeOk,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const filtered = !!(from || to || trxId);
  return (
    <>
      <div role="tablist" aria-label={t('title')} className="flex gap-1 overflow-x-auto rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
        {TABS.map((d) => (
          <button key={d} role="tab" type="button" aria-selected={tab === d} onClick={() => setTab(d)} className={cx('min-h-10 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-medium', tab === d ? 'bg-white shadow dark:bg-zinc-950' : 'text-zinc-600 dark:text-zinc-400')}>
            {t(`tab.${d}`)}
          </button>
        ))}
      </div>
      <Card className="grid grid-cols-2 gap-3">
        <TextField label={t('from')} type="date" ltr max={to || undefined} value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField label={t('to')} type="date" ltr min={from || undefined} value={to} onChange={(e) => setTo(e.target.value)} />
        <TextField fieldClassName="col-span-2" label={t('searchTrx')} hint={t('searchTrxHint')} inputMode="numeric" ltr value={trx} onChange={(e) => setTrx(cleanTrxInput(e.target.value))} />
        {!rangeOk && <p role="alert" className="col-span-2 text-sm font-medium text-red-700 dark:text-red-400">{t('badRange')}</p>}
      </Card>
      {q.isPending && rangeOk && <LoadingBlock rows={2} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState title={filtered ? t('noMatches') : t(`empty.${tab}`)} hint={tab === 'PENDING' && !filtered ? t('emptyHint') : undefined} />}
      <div className="flex flex-col gap-3">
        {items.map((r) => (
          <ReceiptCard key={r.id} r={r} canDecide reviewer={reviewer} />
        ))}
      </div>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
    </>
  );
}

/** The platform owner's page: what providers paid for their packages, and the customers' receipts of the provider they are working in. */
export function PaymentsScreen() {
  const t = useTranslations('Admin.payments');
  const tp = useTranslations('Admin.providerPayments.queue');
  const tg = useTranslations('Admin.shell');
  const { user } = useScope();
  const [view, setView] = useState<'providers' | 'customers'>('providers');
  // Only the platform owner reviews payments. The menu hides this page from providers and the API refuses what they must not do.
  if (user.role !== 'SUPER_ADMIN') return <EmptyState title={tg('forbidden')} />;
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <div role="tablist" aria-label={t('title')} className="flex gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
        {(['providers', 'customers'] as const).map((v) => (
          <button key={v} role="tab" type="button" aria-selected={view === v} onClick={() => setView(v)} className={cx('min-h-10 flex-1 rounded-lg px-3 text-sm font-medium', view === v ? 'bg-white shadow dark:bg-zinc-950' : 'text-zinc-600 dark:text-zinc-400')}>
            {tp(`tabs.${v}`)}
          </button>
        ))}
      </div>
      {view === 'providers' ? (
        <ProviderPaymentsQueue />
      ) : (
        <NeedsTenant>
          <Queue />
        </NeedsTenant>
      )}
    </>
  );
}
