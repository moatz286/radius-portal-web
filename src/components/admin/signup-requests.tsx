'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { listSignupRequests, updateSignupRequest } from '@/lib/admin-api';
import type { SignupRequest, SignupStatus } from '@/lib/admin-types';
import { formatDateTime } from '@/lib/khartoum';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';

const STATUSES: SignupStatus[] = ['NEW', 'CONTACTED', 'APPROVED', 'REJECTED'];
const TONE = { NEW: 'warn', CONTACTED: 'neutral', APPROVED: 'good', REJECTED: 'neutral' } as const;

function Row({ r }: { r: SignupRequest }) {
  const t = useTranslations('Admin.signups');
  const locale = useLocale();
  const qc = useQueryClient();
  const [note, setNote] = useState(r.note ?? '');
  const save = useMutation({
    mutationFn: (input: { status?: SignupStatus; note?: string | null }) => updateSignupRequest(r.id, input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['signup-requests'] }),
  });
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{r.companyName}</p>
        <Badge tone={TONE[r.status]}>{t(`status.${r.status}`)}</Badge>
      </div>
      <p className="text-sm">{r.contactName} · <bdi dir="ltr">{r.email}</bdi> · <bdi dir="ltr">{r.phone}</bdi></p>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {formatDateTime(r.createdAt, locale)}
        {r.tier ? ` · ${t('tier')}: ${r.tier}` : ''}
        {r.desiredSlug ? ` · ${t('slug')}: ${r.desiredSlug}` : ''}
      </p>
      {r.message && <p className="text-sm">{r.message}</p>}
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <TextField label={t('note')} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
        <Button variant="secondary" disabled={save.isPending || note.trim() === (r.note ?? '')} onClick={() => save.mutate({ note: note.trim() || null })}>{t('saveNote')}</Button>
        <SelectField label={t('setStatus')} value={r.status} onChange={(e) => save.mutate({ status: e.target.value as SignupStatus })}>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
        </SelectField>
      </div>
      <InlineError error={save.error} />
    </Card>
  );
}

export function SignupRequestsScreen() {
  const t = useTranslations('Admin.signups');
  const [status, setStatus] = useState<'' | SignupStatus>('');
  const q = useQuery({ queryKey: ['signup-requests', status], queryFn: () => listSignupRequests(status || undefined) });
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <Card>
        <SelectField label={t('filter')} value={status} onChange={(e) => setStatus(e.target.value as '' | SignupStatus)}>
          <option value="">{t('all')}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
        </SelectField>
      </Card>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} hint={t('emptyHint')} />}
      <ul className="flex flex-col gap-3">
        {q.data?.map((r) => <li key={r.id}><Row r={r} /></li>)}
      </ul>
    </>
  );
}
