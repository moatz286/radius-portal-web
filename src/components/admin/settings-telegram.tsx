'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { getTelegram, testTelegram, updateTelegram } from '@/lib/admin-api';
import type { TelegramSettings } from '@/lib/admin-types';
import { ErrorState, InlineError, LoadingBlock } from '@/components/ui/states';
import { Button, Card, TextField } from '@/components/ui/ui';
import { useScope } from './auth';

function TelegramForm({ data, tenantId }: { data: TelegramSettings; tenantId: string | undefined }) {
  const t = useTranslations('Admin.settings.telegram');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const [enabled, setEnabled] = useState(data.enabled);
  const [token, setToken] = useState(''); // never read back: empty means "keep"
  const [chat, setChat] = useState(data.chatId ?? '');
  const [events, setEvents] = useState(data.events);
  const [saved, setSaved] = useState(false);
  const touch = <T,>(set: (v: T) => void) => (v: T) => { setSaved(false); set(v); };
  const save = useMutation({
    mutationFn: () => updateTelegram({ tenantId, enabled, chatId: chat.trim() || null, events, ...(token ? { botToken: token.trim() } : {}) }),
    onSuccess: () => { setSaved(true); setToken(''); void qc.invalidateQueries({ queryKey: ['telegram'] }); },
  });
  const test = useMutation({ mutationFn: () => testTelegram(tenantId) });
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={enabled} onChange={(e) => touch(setEnabled)(e.target.checked)} />{t('on')}</label>
      <TextField label={t('token')} hint={data.tokenSet ? t('tokenKept') : t('tokenHint')} ltr autoComplete="off" value={token} onChange={(e) => touch(setToken)(e.target.value)} />
      <TextField label={t('chat')} hint={t('chatHint')} ltr value={chat} onChange={(e) => touch(setChat)(e.target.value)} />
      <fieldset className="flex flex-col gap-1">
        <legend className="text-sm font-medium">{t('events')}</legend>
        {(['ticket', 'receipt'] as const).map((k) => (
          <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={events[k]} onChange={(e) => touch(setEvents)({ ...events, [k]: e.target.checked })} />{t(`event.${k}`)}</label>
        ))}
      </fieldset>
      <InlineError error={save.error ?? test.error} />
      {saved && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{t('saved')}</p>}
      {test.data && (
        <p role="status" className={test.data.ok ? 'text-sm text-emerald-800 dark:text-emerald-300' : 'text-sm font-medium text-red-700 dark:text-red-400'}>
          {test.data.ok ? t('testSent') : t('testFailed')}
          {test.data.error && <span dir="ltr" className="block text-xs font-normal">{test.data.error}</span>}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={save.isPending}>{tc('actions.save')}</Button>
        <Button variant="secondary" onClick={() => test.mutate()} disabled={!data.ready || test.isPending}>{t('sendTest')}</Button>
      </div>
    </form>
  );
}

/** Telegram alerts for a provider's staff. Set by the platform owner, like the other gateways. */
export function TelegramCard() {
  const t = useTranslations('Admin.settings.telegram');
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['telegram', tenantId], queryFn: () => getTelegram(tenantId) });
  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{t('title')}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('hint')}</p>
      </div>
      {q.isPending && <LoadingBlock rows={2} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && <TelegramForm key={`${tenantId ?? 'own'}-${q.data.tokenSet}`} data={q.data} tenantId={tenantId} />}
    </Card>
  );
}
