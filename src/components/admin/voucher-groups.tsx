'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { addCardsToGroup, addDataToGroup, deleteCardGroup, fetchBatchPdf, fetchBatchPrintPage, listBatchGroups, listCardDesigns, resetGroup } from '@/lib/admin-api';
import { downloadBlob } from '@/lib/csv';
import { printHtmlPage } from '@/components/print/voucher-sheet';
import type { BatchGroup } from '@/lib/admin-types';
import { formatDateTime, khartoumDay } from '@/lib/khartoum';
import { describeData } from '@/lib/format';
import { parseInteger } from '@/lib/input';
import { LoadMore } from '@/components/ui/load-more';
import { EmptyState, ErrorState, InlineError, LoadingBlock } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';

type Action = 'add' | 'data' | 'reset' | 'delete' | null;

const size = (mib: number) => {
  const d = describeData(mib);
  return `${d.value} ${d.unit === 'gb' ? 'GB' : 'MB'}`;
};

function Group({ g, onShowCards }: { g: BatchGroup; onShowCards: (id: string) => void }) {
  const t = useTranslations('Admin.vouchers.groups');
  const locale = useLocale();
  const qc = useQueryClient();
  const [action, setAction] = useState<Action>(null);
  const [amount, setAmount] = useState('10');
  const [done, setDone] = useState<string | null>(null);
  const [designId, setDesignId] = useState('');
  const { tenantId } = useScope();
  const designs = useQuery({ queryKey: ['card-designs', tenantId], queryFn: () => listCardDesigns(tenantId) });
  const print = useMutation({ mutationFn: async () => printHtmlPage(await fetchBatchPrintPage(g.id, designId || undefined)) });
  const pdf = useMutation({ mutationFn: async () => downloadBlob(`cards-${khartoumDay()}.pdf`, await fetchBatchPdf(g.id, designId || undefined)) });
  const n = parseInteger(amount);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['voucher-groups'] });
    void qc.invalidateQueries({ queryKey: ['vouchers'] });
  };
  const finish = (message: string) => {
    setDone(message);
    setAction(null);
    refresh();
  };
  const add = useMutation({ mutationFn: () => addCardsToGroup(g.id, n), onSuccess: (r) => finish(t('added', { count: r.added })) });
  const data = useMutation({ mutationFn: () => addDataToGroup(g.id, n), onSuccess: (r) => finish(t('topped', { count: r.topped, skipped: r.skipped })) });
  const reset = useMutation({ mutationFn: () => resetGroup(g.id), onSuccess: (r) => finish(t('wasReset', { count: r.reset, skipped: r.skipped })) });
  const remove = useMutation({ mutationFn: () => deleteCardGroup(g.id), onSuccess: (r) => finish(r.groupRemoved ? t('groupDeleted', { count: r.deleted }) : t('partlyDeleted', { count: r.deleted, skipped: r.skipped })) });
  const c = g.counts;
  const unused = c.UNUSED ?? 0;
  const pending = add.isPending || data.isPending || reset.isPending || remove.isPending;
  return (
    <li>
      <Card className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold">
              {g.planName ?? '—'} {g.dataMiB !== null && <span className="text-zinc-600 dark:text-zinc-400">· {size(g.dataMiB)}</span>}
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {formatDateTime(g.createdAt, locale)}
              {g.resellerName ? ` · ${g.resellerName}` : ''}
            </p>
          </div>
          <Badge>{t('total', { count: g.quantity })}</Badge>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Badge tone="neutral">{t('unused', { count: unused })}</Badge>
          <Badge tone="good">{t('active', { count: c.ACTIVE ?? 0 })}</Badge>
          <Badge tone="warn">{t('finished', { count: (c.EXPIRED ?? 0) + (c.DEPLETED ?? 0) })}</Badge>
          <Badge>{t('sold', { count: g.sold })}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => print.mutate()} disabled={print.isPending}>{t('print')}</Button>
          <Button variant="secondary" onClick={() => pdf.mutate()} disabled={pdf.isPending}>{pdf.isPending ? t('pdfMaking') : t('pdf')}</Button>
          <Button variant="secondary" onClick={() => onShowCards(g.id)}>{t('showCards')}</Button>
          <Button variant="secondary" onClick={() => setAction(action === 'add' ? null : 'add')}>{t('addCards')}</Button>
          {g.dataMiB !== null && <Button variant="secondary" onClick={() => setAction(action === 'data' ? null : 'data')}>{t('addData')}</Button>}
          <Button variant="secondary" onClick={() => setAction(action === 'reset' ? null : 'reset')}>{t('reset')}</Button>
          <Button variant="secondary" onClick={() => setAction(action === 'delete' ? null : 'delete')}>{t('delete')}</Button>
        </div>
        {designs.data && designs.data.length > 0 && (
          <SelectField label={t('design')} value={designId} onChange={(e) => setDesignId(e.target.value)}>
            <option value="">{t('designDefault')}</option>
            {designs.data.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </SelectField>
        )}
        {(action === 'add' || action === 'data') && (
          <form
            className="flex flex-col gap-2 rounded-xl bg-zinc-50 p-3 dark:bg-zinc-900"
            onSubmit={(e) => {
              e.preventDefault();
              if (action === 'add' && n >= 1 && n <= 2000) add.mutate();
              if (action === 'data' && n >= 1 && n <= 1000) data.mutate();
            }}
          >
            <TextField label={action === 'add' ? t('howMany') : t('gigabytes')} hint={action === 'data' ? t('dataHint') : undefined} inputMode="numeric" ltr value={amount} onChange={(e) => setAmount(e.target.value)} />
            <div className="flex gap-2">
              <Button type="submit" disabled={pending || !(n >= 1)}>{t('apply')}</Button>
              <Button variant="secondary" onClick={() => setAction(null)}>{t('cancel')}</Button>
            </div>
          </form>
        )}
        {action === 'reset' && (
          <div role="alert" className="flex flex-col gap-2 rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950">
            <p>{t('resetConfirm')}</p>
            <div className="flex gap-2">
              <Button variant="danger" onClick={() => reset.mutate()} disabled={pending}>{t('confirmReset')}</Button>
              <Button variant="secondary" onClick={() => setAction(null)}>{t('cancel')}</Button>
            </div>
          </div>
        )}
        {action === 'delete' && (
          <div role="alert" className="flex flex-col gap-2 rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950">
            <p>{t('deleteConfirm')}</p>
            <div className="flex gap-2">
              <Button variant="danger" onClick={() => remove.mutate()} disabled={pending}>{t('confirmDelete')}</Button>
              <Button variant="secondary" onClick={() => setAction(null)}>{t('cancel')}</Button>
            </div>
          </div>
        )}
        {done && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{done}</p>}
        <InlineError error={add.error ?? data.error ?? reset.error ?? remove.error ?? print.error ?? pdf.error} />
      </Card>
    </li>
  );
}

/** The cards grouped by the batch they were made in, with what can be done to each group. */
export function VoucherGroups({ onShowCards }: { onShowCards: (batchId: string) => void }) {
  const t = useTranslations('Admin.vouchers.groups');
  const { tenantId } = useScope();
  const q = useInfiniteQuery({
    queryKey: ['voucher-groups', tenantId],
    queryFn: ({ pageParam }) => listBatchGroups(tenantId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState title={t('empty')} />}
      <ul className="flex flex-col gap-2">
        {items.map((g) => (
          <Group key={g.id} g={g} onShowCards={onShowCards} />
        ))}
      </ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
    </>
  );
}
