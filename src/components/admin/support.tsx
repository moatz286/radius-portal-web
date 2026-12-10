'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { closeTicket, createFaq, deleteFaq, getTicket, listFaq, listTickets, reopenTicket, replyTicket, updateFaq } from '@/lib/admin-api';
import type { FaqItem, TicketStatus, TicketSummary } from '@/lib/admin-types';
import { formatDateTime } from '@/lib/khartoum';
import { LoadMore } from '@/components/ui/load-more';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

const TONE = { OPEN: 'warn', ANSWERED: 'good', CLOSED: 'neutral' } as const;
const area = 'rounded-xl border border-zinc-300 bg-white px-3 py-2 text-base font-normal dark:border-zinc-700 dark:bg-zinc-900';

function Thread({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useTranslations('Admin.support');
  const tc = useTranslations('Admin');
  const locale = useLocale();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const q = useQuery({ queryKey: ['ticket', id], queryFn: () => getTicket(id) });
  const done = (d: unknown) => {
    qc.setQueryData(['ticket', id], d);
    void qc.invalidateQueries({ queryKey: ['tickets'] });
  };
  const reply = useMutation({ mutationFn: () => replyTicket(id, text.trim()), onSuccess: (d) => { setText(''); done(d); } });
  const close = useMutation({ mutationFn: () => closeTicket(id), onSuccess: done });
  const reopen = useMutation({ mutationFn: () => reopenTicket(id), onSuccess: done });
  const d = q.data;
  return (
    <Modal title={d?.subject ?? t('ticket')} onClose={onClose} closeLabel={tc('actions.close')}>
      <div className="flex flex-col gap-3">
        {q.isPending && <LoadingBlock />}
        {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
        {d && (
          <>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {d.subscriber ? <>{d.subscriber.fullName} · <bdi dir="ltr">{d.subscriber.username}</bdi>{d.subscriber.phone ? <> · <bdi dir="ltr">{d.subscriber.phone}</bdi></> : null}</> : null}
            </p>
            <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
              {d.messages.map((m) => (
                <li key={m.id} className={m.author === 'STAFF' ? 'self-end' : 'self-start'}>
                  <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.author === 'STAFF' ? 'bg-emerald-100 dark:bg-emerald-950' : 'bg-zinc-100 dark:bg-zinc-800'}`}>
                    <p className="whitespace-pre-wrap">{m.body}</p>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{m.author === 'STAFF' ? t('staff') : t('customer')} · {formatDateTime(m.createdAt, locale)}</p>
                  </div>
                </li>
              ))}
            </ul>
            {d.status !== 'CLOSED' ? (
              <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) reply.mutate(); }}>
                <label className="flex flex-col gap-1 text-sm font-medium">{t('yourReply')}<textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} className={area} /></label>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="secondary" onClick={() => close.mutate()} disabled={close.isPending}>{t('closeTicket')}</Button>
                  <Button type="submit" disabled={!text.trim() || reply.isPending}>{t('send')}</Button>
                </div>
              </form>
            ) : (
              <div className="flex justify-end"><Button variant="secondary" onClick={() => reopen.mutate()} disabled={reopen.isPending}>{t('reopen')}</Button></div>
            )}
            <InlineError error={reply.error ?? close.error ?? reopen.error} />
          </>
        )}
      </div>
    </Modal>
  );
}

function Tickets() {
  const t = useTranslations('Admin.support');
  const locale = useLocale();
  const { tenantId } = useScope();
  const [status, setStatus] = useState<TicketStatus | ''>('OPEN');
  const [open, setOpen] = useState<string | null>(null);
  const q = useInfiniteQuery({
    queryKey: ['tickets', tenantId, status],
    queryFn: ({ pageParam }) => listTickets({ tenantId, status: status || undefined }, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items: TicketSummary[] = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <section className="flex flex-col gap-3">
      <SelectField label={t('status')} value={status} onChange={(e) => setStatus(e.target.value as TicketStatus | '')}>
        <option value="">{t('all')}</option>
        {(['OPEN', 'ANSWERED', 'CLOSED'] as const).map((s) => <option key={s} value={s}>{t(`statuses.${s}`)}</option>)}
      </SelectField>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState title={t('empty')} />}
      <ul className="flex flex-col gap-2">
        {items.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => setOpen(x.id)} className="w-full text-start">
              <Card className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{x.subject}</p>
                  <Badge tone={TONE[x.status]}>{t(`statuses.${x.status}`)}</Badge>
                </div>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{x.subscriber?.fullName ?? '—'} · {formatDateTime(x.lastMessageAt, locale)}</p>
              </Card>
            </button>
          </li>
        ))}
      </ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
      {open && <Thread id={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

function FaqForm({ item, onClose }: { item?: FaqItem; onClose: () => void }) {
  const t = useTranslations('Admin.support');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [question, setQuestion] = useState(item?.question ?? '');
  const [answer, setAnswer] = useState(item?.answer ?? '');
  const [order, setOrder] = useState(String(item?.sortOrder ?? 0));
  const n = Number(order);
  const valid = question.trim() !== '' && answer.trim() !== '' && Number.isInteger(n) && n >= 0;
  const save = useMutation({
    mutationFn: () => (item ? updateFaq(item.id, { question: question.trim(), answer: answer.trim(), sortOrder: n }) : createFaq({ tenantId, question: question.trim(), answer: answer.trim(), sortOrder: n })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['faq'] }); onClose(); },
  });
  return (
    <Modal title={item ? t('editFaq') : t('newFaq')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
        <TextField label={t('question')} value={question} maxLength={300} onChange={(e) => setQuestion(e.target.value)} />
        <label className="flex flex-col gap-1 text-sm font-medium">{t('answer')}<textarea rows={4} maxLength={3000} value={answer} onChange={(e) => setAnswer(e.target.value)} className={area} /></label>
        <TextField label={t('order')} inputMode="numeric" ltr value={order} onChange={(e) => setOrder(e.target.value)} />
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!valid || save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Faq() {
  const t = useTranslations('Admin.support');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [form, setForm] = useState<FaqItem | 'new' | null>(null);
  const q = useQuery({ queryKey: ['faq', tenantId], queryFn: () => listFaq(tenantId) });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['faq'] });
  const toggle = useMutation({ mutationFn: (f: FaqItem) => updateFaq(f.id, { isActive: !f.isActive }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id: string) => deleteFaq(id), onSuccess: refresh });
  return (
    <section className="flex flex-col gap-3">
      <div className="flex justify-end"><Button onClick={() => setForm('new')}>{t('newFaq')}</Button></div>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('noFaq')} hint={t('noFaqHint')} />}
      <ul className="flex flex-col gap-2">
        {q.data?.map((f) => (
          <li key={f.id}>
            <Card className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{f.question}</p>
                {!f.isActive && <Badge tone="neutral">{t('hidden')}</Badge>}
              </div>
              <p className="whitespace-pre-wrap text-sm">{f.answer}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setForm(f)}>{t('editFaq')}</Button>
                <Button variant="secondary" onClick={() => toggle.mutate(f)} disabled={toggle.isPending}>{f.isActive ? t('hide') : t('show')}</Button>
                <Button variant="secondary" onClick={() => remove.mutate(f.id)} disabled={remove.isPending}>{t('delete')}</Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      <InlineError error={toggle.error ?? remove.error} />
      {form && <FaqForm item={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
    </section>
  );
}

function Support() {
  const t = useTranslations('Admin.support');
  const [tab, setTab] = useState<'tickets' | 'faq'>('tickets');
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <div role="tablist" className="flex gap-2">
        {(['tickets', 'faq'] as const).map((k) => <Button key={k} role="tab" aria-selected={tab === k} variant={tab === k ? 'primary' : 'secondary'} onClick={() => setTab(k)}>{t(`tab.${k}`)}</Button>)}
      </div>
      {tab === 'tickets' ? <Tickets /> : <Faq />}
    </>
  );
}

export function SupportScreen() {
  return (
    <NeedsTenant>
      <Support />
    </NeedsTenant>
  );
}
