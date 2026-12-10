'use client';

import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { createExpense, deleteExpense, listExpenses, updateExpense } from '@/lib/admin-api';
import type { Expense } from '@/lib/admin-types';
import { formatMoney } from '@/lib/format';
import { formatDay, khartoumDay } from '@/lib/khartoum';
import { toWesternDigits } from '@/lib/trx';
import { LoadMore } from '@/components/ui/load-more';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Button, Card, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

function ExpenseForm({ expense, onClose }: { expense?: Expense; onClose: () => void }) {
  const t = useTranslations('Admin.expenses');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [category, setCategory] = useState(expense?.category ?? '');
  const [amount, setAmount] = useState(expense?.amount ?? '');
  const [note, setNote] = useState(expense?.note ?? '');
  const [spentOn, setSpentOn] = useState(expense?.spentOn ?? khartoumDay());
  const clean = toWesternDigits(amount).trim();
  const valid = category.trim() !== '' && /^\d+(\.\d{1,2})?$/.test(clean) && Number(clean) > 0;
  const save = useMutation({
    mutationFn: () =>
      expense
        ? updateExpense(expense.id, { category: category.trim(), amount: clean, note: note.trim() || null, spentOn })
        : createExpense({ tenantId, category: category.trim(), amount: clean, note: note.trim() || undefined, spentOn }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['expenses'] });
      onClose();
    },
  });
  const suggested = t.raw('suggested') as string[];
  return (
    <Modal title={expense ? t('edit') : t('create')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
        <TextField label={t('category')} list="expense-categories" value={category} maxLength={40} onChange={(e) => setCategory(e.target.value)} />
        <datalist id="expense-categories">{suggested.map((c) => <option key={c} value={c} />)}</datalist>
        <TextField label={t('amount')} inputMode="decimal" ltr value={amount} onChange={(e) => setAmount(e.target.value)} />
        <TextField label={t('date')} type="date" ltr max={khartoumDay()} value={spentOn} onChange={(e) => setSpentOn(e.target.value)} />
        <TextField label={t('note')} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!valid || save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Row({ e, onEdit }: { e: Expense; onEdit: () => void }) {
  const t = useTranslations('Admin.expenses');
  const locale = useLocale();
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation({ mutationFn: () => deleteExpense(e.id), onSuccess: () => void qc.invalidateQueries({ queryKey: ['expenses'] }) });
  return (
    <li>
      <Card className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold">{e.category}</p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{formatDay(e.spentOn, locale)}{e.note ? ` · ${e.note}` : ''}</p>
          </div>
          <p className="font-semibold">{formatMoney(e.amount, locale)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onEdit}>{t('edit')}</Button>
          {!confirming && <Button variant="secondary" onClick={() => setConfirming(true)}>{t('delete')}</Button>}
        </div>
        {confirming && (
          <div role="alert" className="flex flex-col gap-2 rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950">
            <p>{t('deleteConfirm', { category: e.category, amount: formatMoney(e.amount, locale) })}</p>
            <div className="flex gap-2">
              <Button variant="danger" onClick={() => remove.mutate()} disabled={remove.isPending}>{t('confirmDelete')}</Button>
              <Button variant="secondary" onClick={() => setConfirming(false)}>{t('keep')}</Button>
            </div>
          </div>
        )}
        <InlineError error={remove.error} />
      </Card>
    </li>
  );
}

function Expenses() {
  const t = useTranslations('Admin.expenses');
  const locale = useLocale();
  const { tenantId } = useScope();
  const [form, setForm] = useState<Expense | 'new' | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const q = useInfiniteQuery({
    queryKey: ['expenses', tenantId, from, to],
    queryFn: ({ pageParam }) => listExpenses({ tenantId, from: from || undefined, to: to || undefined }, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={<Button onClick={() => setForm('new')}>{t('create')}</Button>} />
      <Card className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
        <TextField label={t('from')} type="date" ltr max={to || undefined} value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField label={t('to')} type="date" ltr min={from || undefined} value={to} onChange={(e) => setTo(e.target.value)} />
        {q.data && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {t('total')}: <span className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">{formatMoney(q.data.pages[0]!.total, locale)}</span>
          </p>
        )}
      </Card>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState title={t('empty')} hint={t('emptyHint')} action={<Button onClick={() => setForm('new')}>{t('create')}</Button>} />}
      <ul className="flex flex-col gap-2">{items.map((e) => <Row key={e.id} e={e} onEdit={() => setForm(e)} />)}</ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
      {form && <ExpenseForm expense={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
    </>
  );
}

export function ExpensesScreen() {
  return (
    <NeedsTenant>
      <Expenses />
    </NeedsTenant>
  );
}
