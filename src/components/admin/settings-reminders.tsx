'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { getReminders, listMessages, retryMessage, testReminder, updateReminders, type ReminderChanges } from '@/lib/admin-api';
import type { MessageLogItem, MessageStatus, ReminderSettings, TemplateKind } from '@/lib/admin-types';
import { parseInteger } from '@/lib/input';
import { formatDateTime } from '@/lib/khartoum';
import { LoadMore } from '@/components/ui/load-more';
import { ErrorState, InlineError, LoadingBlock } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';

const KINDS: TemplateKind[] = ['expirySoon', 'expired', 'debtSuspended'];
const KIND_KEY = { expirySoon: 'EXPIRY_SOON', expired: 'EXPIRED', debtSuspended: 'DEBT_SUSPENDED' } as const;
const STATUS_TONE: Record<MessageStatus, 'good' | 'neutral' | 'warn' | 'bad'> = { SENT: 'good', PENDING: 'neutral', SENDING: 'neutral', SKIPPED: 'warn', FAILED: 'bad' };

function ReminderForm({ data, tenantId }: { data: ReminderSettings; tenantId: string | undefined }) {
  const t = useTranslations('Admin.settings.reminders');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const [enabled, setEnabled] = useState(data.enabled);
  const [provider, setProvider] = useState<'' | 'webhook' | 'twilio'>(data.provider ?? '');
  const [country, setCountry] = useState(data.countryCode);
  const [url, setUrl] = useState(data.webhook.url ?? '');
  const [secret, setSecret] = useState(''); // never read back: empty means "keep"
  const [sid, setSid] = useState(data.twilio.accountSid ?? '');
  const [from, setFrom] = useState(data.twilio.from ?? '');
  const [channel, setChannel] = useState(data.twilio.channel);
  const [token, setToken] = useState('');
  const [soon, setSoon] = useState(data.triggers.expirySoon.enabled);
  const [days, setDays] = useState(String(data.triggers.expirySoon.daysBefore));
  const [expired, setExpired] = useState(data.triggers.expired.enabled);
  const [debt, setDebt] = useState(data.triggers.debtSuspended.enabled);
  const [texts, setTexts] = useState<Record<TemplateKind, string>>({ expirySoon: data.templates.expirySoon ?? '', expired: data.templates.expired ?? '', debtSuspended: data.templates.debtSuspended ?? '' });
  const [cardText, setCardText] = useState(data.cardTemplate ?? '');
  const [saved, setSaved] = useState(false);
  const n = parseInteger(days);
  const valid = n >= 1 && n <= 30 && /^\d{1,4}$/.test(country);
  const touch = <T,>(set: (v: T) => void) => (v: T) => {
    setSaved(false);
    set(v);
  };
  const save = useMutation({
    mutationFn: () => {
      const body: ReminderChanges = {
        tenantId,
        provider: provider || null,
        countryCode: country,
        triggers: { expirySoon: { enabled: soon, daysBefore: n }, expired: { enabled: expired }, debtSuspended: { enabled: debt } },
        templates: Object.fromEntries(KINDS.map((k) => [k, texts[k].trim() || null])),
        cardTemplate: cardText.trim() || null,
        webhook: { url: url.trim() || null, ...(secret ? { secret } : {}) },
        twilio: { accountSid: sid.trim() || null, from: from.trim() || null, channel, ...(token ? { authToken: token } : {}) },
        enabled,
      };
      return updateReminders(body);
    },
    onSuccess: () => {
      setSaved(true);
      setSecret('');
      setToken('');
      void qc.invalidateQueries({ queryKey: ['reminders'] });
    },
  });
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); setSaved(false); if (valid) save.mutate(); }}>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={enabled} onChange={(e) => touch(setEnabled)(e.target.checked)} className="h-5 w-5" />
        {t('enabled')}
      </label>
      <SelectField label={t('provider')} value={provider} onChange={(e) => touch(setProvider)(e.target.value as '' | 'webhook' | 'twilio')}>
        <option value="">{t('noProvider')}</option>
        <option value="webhook">{t('webhook')}</option>
        <option value="twilio">Twilio</option>
      </SelectField>
      {provider === 'webhook' && (
        <>
          <TextField label={t('webhookUrl')} hint={t('webhookUrlHint')} ltr type="url" value={url} onChange={(e) => touch(setUrl)(e.target.value)} />
          <TextField label={t('secret')} hint={data.webhook.secretSet ? t('secretKept') : t('secretHint')} ltr type="password" autoComplete="off" value={secret} onChange={(e) => touch(setSecret)(e.target.value)} />
        </>
      )}
      {provider === 'twilio' && (
        <>
          <TextField label={t('accountSid')} ltr value={sid} onChange={(e) => touch(setSid)(e.target.value)} />
          <TextField label={t('authToken')} hint={data.twilio.authTokenSet ? t('secretKept') : undefined} ltr type="password" autoComplete="off" value={token} onChange={(e) => touch(setToken)(e.target.value)} />
          <TextField label={t('from')} hint={t('fromHint')} ltr value={from} onChange={(e) => touch(setFrom)(e.target.value)} />
          <SelectField label={t('channel')} value={channel} onChange={(e) => touch(setChannel)(e.target.value as 'sms' | 'whatsapp')}>
            <option value="sms">SMS</option>
            <option value="whatsapp">WhatsApp</option>
          </SelectField>
        </>
      )}
      <TextField label={t('countryCode')} hint={t('countryCodeHint')} inputMode="numeric" ltr value={country} onChange={(e) => touch(setCountry)(e.target.value.replace(/\D/g, '').slice(0, 4))} />
      <fieldset className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
        <legend className="px-1 text-sm font-semibold">{t('when')}</legend>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={soon} onChange={(e) => touch(setSoon)(e.target.checked)} className="h-5 w-5" />
          {t('expirySoon')}
        </label>
        {soon && <TextField label={t('daysBefore')} inputMode="numeric" ltr value={days} onChange={(e) => touch(setDays)(e.target.value)} error={days && !(n >= 1 && n <= 30) ? t('daysRange') : null} />}
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={expired} onChange={(e) => touch(setExpired)(e.target.checked)} className="h-5 w-5" />
          {t('expired')}
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={debt} onChange={(e) => touch(setDebt)(e.target.checked)} className="h-5 w-5" />
          {t('debtSuspended')}
        </label>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('whenHint')}</p>
      </fieldset>
      <fieldset className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
        <legend className="px-1 text-sm font-semibold">{t('texts')}</legend>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('textsHint', { placeholders: data.placeholders.map((p) => `{${p}}`).join(' ') })}</p>
        {KINDS.map((k) => (
          <label key={k} className="flex flex-col gap-1 text-sm font-medium">
            {t(`kind.${KIND_KEY[k]}`)}
            <textarea
              rows={3}
              maxLength={500}
              value={texts[k]}
              placeholder={data.defaultTemplates[k]}
              onChange={(e) => touch((v: string) => setTexts((s) => ({ ...s, [k]: v })))(e.target.value)}
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-base font-normal dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
        ))}
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t('cardText')}
          <textarea
            rows={3}
            maxLength={500}
            value={cardText}
            placeholder={data.defaultCardTemplate}
            onChange={(e) => touch((v: string) => setCardText(v))(e.target.value)}
            className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-base font-normal dark:border-zinc-700 dark:bg-zinc-900"
          />
          <span className="text-xs font-normal text-zinc-600 dark:text-zinc-400">{t('cardTextHint', { placeholders: data.cardPlaceholders.map((p) => `{${p}}`).join(' ') })}</span>
        </label>
      </fieldset>
      <InlineError error={save.error} />
      {saved && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{t('saved')}</p>}
      <Button type="submit" disabled={!valid || save.isPending} className="self-start">{tc('actions.save')}</Button>
    </form>
  );
}

function TestMessage({ tenantId, ready }: { tenantId: string | undefined; ready: boolean }) {
  const t = useTranslations('Admin.settings.reminders');
  const qc = useQueryClient();
  const [phone, setPhone] = useState('');
  const send = useMutation({
    mutationFn: () => testReminder({ tenantId, phone: phone.trim() }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['messages'] }),
  });
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (phone.trim()) send.mutate(); }}>
      <h3 className="font-semibold">{t('test')}</h3>
      {!ready && <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('saveFirst')}</p>}
      <div className="flex flex-wrap items-end gap-2">
        <TextField fieldClassName="min-w-48 flex-1" label={t('testPhone')} ltr inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={!ready || !phone.trim() || send.isPending}>{t('sendTest')}</Button>
      </div>
      <InlineError error={send.error} />
      {send.data && (
        <p role="status" className={send.data.status === 'SENT' ? 'text-sm text-emerald-800 dark:text-emerald-300' : 'text-sm font-medium text-red-700 dark:text-red-400'}>
          {send.data.status === 'SENT' ? t('testSent') : t('testFailed')}
          {send.data.error && <span dir="ltr" className="block text-xs font-normal">{send.data.error}</span>}
        </p>
      )}
    </form>
  );
}

function MessageRow({ m, tenantId }: { m: MessageLogItem; tenantId: string | undefined }) {
  const t = useTranslations('Admin.settings.reminders');
  const locale = useLocale();
  const qc = useQueryClient();
  const retry = useMutation({ mutationFn: () => retryMessage(m.id, tenantId), onSuccess: () => void qc.invalidateQueries({ queryKey: ['messages'] }) });
  return (
    <li className="flex flex-col gap-1 border-t border-zinc-200 pt-2 first:border-0 first:pt-0 dark:border-zinc-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">
          {t(`kind.${m.kind}`)} · <bdi dir="ltr">{m.username ?? m.phone ?? '—'}</bdi>
        </p>
        <div className="flex items-center gap-2">
          <Badge tone={STATUS_TONE[m.status]}>{t(`status.${m.status}`)}</Badge>
          {m.status === 'FAILED' && m.kind !== 'TEST' && <Button variant="secondary" onClick={() => retry.mutate()} disabled={retry.isPending}>{t('retry')}</Button>}
        </div>
      </div>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">{formatDateTime(m.createdAt, locale)} · {m.body}</p>
      {m.error && <p dir="ltr" className="text-start text-xs text-red-700 dark:text-red-400">{m.error}</p>}
      <InlineError error={retry.error} />
    </li>
  );
}

function MessageLog({ tenantId }: { tenantId: string | undefined }) {
  const t = useTranslations('Admin.settings.reminders');
  const [status, setStatus] = useState<MessageStatus | ''>('');
  const q = useInfiniteQuery({
    queryKey: ['messages', tenantId, status],
    queryFn: ({ pageParam }) => listMessages({ tenantId, status: status || undefined }, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t('log')}</h3>
        <select aria-label={t('statusFilter')} value={status} onChange={(e) => setStatus(e.target.value as MessageStatus | '')} className="min-h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm dark:border-zinc-700 dark:bg-zinc-900">
          <option value="">{t('allStatuses')}</option>
          {(['SENT', 'PENDING', 'FAILED', 'SKIPPED'] as const).map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
        </select>
      </div>
      {q.isPending && <LoadingBlock rows={1} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('noMessages')}</p>}
      <ul className="flex flex-col gap-2">{items.map((m) => <MessageRow key={m.id} m={m} tenantId={tenantId} />)}</ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
    </div>
  );
}

export function RemindersCard() {
  const t = useTranslations('Admin.settings.reminders');
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['reminders', tenantId], queryFn: () => getReminders(tenantId) });
  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{t('title')}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('hint')}</p>
      </div>
      {q.isPending && <LoadingBlock rows={2} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && (
        <>
          <ReminderForm key={tenantId ?? 'own'} data={q.data} tenantId={tenantId} />
          <TestMessage tenantId={tenantId} ready={q.data.ready} />
          <MessageLog tenantId={tenantId} />
        </>
      )}
    </Card>
  );
}
