'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState, useSyncExternalStore } from 'react';
import { createNotice, deleteNotice, listAllNotices, listLiveNotices, updateNotice } from '@/lib/admin-api';
import type { PlatformNotice } from '@/lib/admin-types';
import { formatDateTime } from '@/lib/khartoum';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, TextField } from '@/components/ui/ui';

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const key = (userId: string) => `rb_dismissed_notices:${userId}`;
const read = (userId: string): string[] => {
  try {
    return JSON.parse(window.localStorage.getItem(key(userId)) ?? '[]') as string[];
  } catch {
    return [];
  }
};
const snapshot = (userId: string) => () => window.localStorage.getItem(key(userId)) ?? '[]';

/** The owner's live notices, each with a Got it button that hides it for this user on this browser. */
export function NoticeBanner({ userId }: { userId: string }) {
  const t = useTranslations('Admin.news');
  const raw = useSyncExternalStore(subscribe, snapshot(userId), () => '[]');
  const q = useQuery({ queryKey: ['notices'], queryFn: listLiveNotices, refetchInterval: 5 * 60_000, retry: false });
  const dismissed = new Set<string>((() => { try { return JSON.parse(raw) as string[]; } catch { return []; } })());
  const shown = (q.data ?? []).filter((n) => !dismissed.has(n.id));
  if (shown.length === 0) return null;
  const dismiss = (id: string) => {
    try {
      window.localStorage.setItem(key(userId), JSON.stringify([...new Set([...read(userId), id])].slice(-50)));
    } catch {
      /* storage unavailable: it will show again next time */
    }
    listeners.forEach((fn) => fn());
  };
  return (
    <div className="flex flex-col gap-2">
      {shown.map((n) => (
        <div key={n.id} role="status" className="flex flex-col gap-1 rounded-2xl border border-sky-300 bg-sky-50 p-3 text-sm dark:border-sky-800 dark:bg-sky-950">
          <p className="font-semibold">{n.title}</p>
          <p className="whitespace-pre-wrap">{n.body}</p>
          <Button variant="secondary" onClick={() => dismiss(n.id)} className="self-start">{t('gotIt')}</Button>
        </div>
      ))}
    </div>
  );
}

const area = 'rounded-xl border border-zinc-300 bg-white px-3 py-2 text-base font-normal dark:border-zinc-700 dark:bg-zinc-900';

function NoticeForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Admin.news');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const save = useMutation({
    mutationFn: () => createNotice({ title: title.trim(), body: body.trim(), startsAt: startsAt ? new Date(startsAt).toISOString() : undefined, endsAt: endsAt ? new Date(endsAt).toISOString() : undefined }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['notices'] }); void qc.invalidateQueries({ queryKey: ['all-notices'] }); onClose(); },
  });
  return (
    <Modal title={t('create')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (title.trim() && body.trim()) save.mutate(); }}>
        <TextField label={t('titleField')} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        <label className="flex flex-col gap-1 text-sm font-medium">{t('body')}<textarea rows={4} maxLength={1500} value={body} onChange={(e) => setBody(e.target.value)} className={area} /></label>
        <TextField label={t('startsAt')} type="datetime-local" ltr value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
        <TextField label={t('endsAt')} type="datetime-local" ltr min={startsAt || undefined} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!title.trim() || !body.trim() || save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Row({ n }: { n: PlatformNotice }) {
  const t = useTranslations('Admin.news');
  const locale = useLocale();
  const qc = useQueryClient();
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['all-notices'] }); void qc.invalidateQueries({ queryKey: ['notices'] }); };
  const toggle = useMutation({ mutationFn: () => updateNotice(n.id, { isActive: !n.isActive }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: () => deleteNotice(n.id), onSuccess: refresh });
  return (
    <li>
      <Card className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">{n.title}</p>
          <Badge tone={n.live ? 'good' : 'neutral'}>{n.live ? t('live') : n.isActive ? t('scheduled') : t('off')}</Badge>
        </div>
        <p className="whitespace-pre-wrap text-sm">{n.body}</p>
        {(n.startsAt || n.endsAt) && <p className="text-xs text-zinc-600 dark:text-zinc-400">{n.startsAt ? formatDateTime(n.startsAt, locale) : '…'} – {n.endsAt ? formatDateTime(n.endsAt, locale) : '…'}</p>}
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => toggle.mutate()} disabled={toggle.isPending}>{n.isActive ? t('turnOff') : t('turnOn')}</Button>
          <Button variant="secondary" onClick={() => remove.mutate()} disabled={remove.isPending}>{t('delete')}</Button>
        </div>
        <InlineError error={toggle.error ?? remove.error} />
      </Card>
    </li>
  );
}

/** The platform owner's page for notices every provider's staff see. */
export function NewsScreen() {
  const t = useTranslations('Admin.news');
  const [adding, setAdding] = useState(false);
  const q = useQuery({ queryKey: ['all-notices'], queryFn: listAllNotices });
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={<Button onClick={() => setAdding(true)}>{t('create')}</Button>} />
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} />}
      <ul className="flex flex-col gap-2">{q.data?.map((n) => <Row key={n.id} n={n} />)}</ul>
      {adding && <NoticeForm onClose={() => setAdding(false)} />}
    </>
  );
}
