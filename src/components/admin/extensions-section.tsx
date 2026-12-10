'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { cancelExtension, grantExtension, listExtensions } from '@/lib/admin-api';
import { parseInteger } from '@/lib/input';
import { formatDateTime } from '@/lib/khartoum';
import { Modal } from '@/components/ui/modal';
import { InlineError } from '@/components/ui/states';
import { Badge, Button, Card, TextField } from '@/components/ui/ui';

const TONE = { ACTIVE: 'warn', SETTLED: 'good', ENDED: 'bad', CANCELLED: 'neutral' } as const;

function GrantModal({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const t = useTranslations('Admin.extensions');
  const tc = useTranslations('Admin');
  const [days, setDays] = useState('3');
  const [reason, setReason] = useState('');
  const n = parseInteger(days);
  const valid = n >= 1 && n <= 30;
  const save = useMutation({ mutationFn: () => grantExtension(id, { days: n, reason: reason.trim() || undefined }), onSuccess: onDone });
  return (
    <Modal title={t('give')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
        <p className="text-sm">{t('body')}</p>
        <TextField label={t('days')} inputMode="numeric" ltr value={days} onChange={(e) => setDays(e.target.value)} />
        <TextField label={t('reason')} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!valid || save.isPending}>{t('give')}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Free days before payment: the log of this subscriber's extensions, with a button to give more or cancel the open one. Hidden for staff who may not adjust subscribers. */
export function ExtensionsSection({ id, disabled }: { id: string; disabled: boolean }) {
  const t = useTranslations('Admin.extensions');
  const ts = useTranslations('Admin.extensions.status');
  const locale = useLocale();
  const qc = useQueryClient();
  const [granting, setGranting] = useState(false);
  const q = useQuery({ queryKey: ['extensions', id], queryFn: () => listExtensions(id), retry: false });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['extensions', id] });
    void qc.invalidateQueries({ queryKey: ['subscriber', id] });
  };
  const cancel = useMutation({ mutationFn: (extensionId: string) => cancelExtension(id, extensionId), onSuccess: refresh });
  if (!q.data) return null;
  const open = q.data.items.find((e) => e.status === 'ACTIVE');
  return (
    <section aria-labelledby="ext-h" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id="ext-h" className="text-lg font-semibold">{t('title')}</h2>
        <Button variant="secondary" onClick={() => setGranting(true)} disabled={disabled || !!open}>{t('give')}</Button>
      </div>
      {q.data.items.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('none')}</p>}
      <ul className="flex flex-col gap-2">
        {q.data.items.map((e) => (
          <li key={e.id}>
            <Card className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <p>{t('until', { when: formatDateTime(e.extendedUntil, locale) })}</p>
                {e.reason && <p className="text-zinc-600 dark:text-zinc-400">{e.reason}</p>}
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={TONE[e.status]}>{ts(e.status)}</Badge>
                {e.status === 'ACTIVE' && <Button variant="secondary" onClick={() => cancel.mutate(e.id)} disabled={cancel.isPending}>{t('cancel')}</Button>}
              </div>
            </Card>
          </li>
        ))}
      </ul>
      <InlineError error={cancel.error} />
      {granting && <GrantModal id={id} onClose={() => setGranting(false)} onDone={() => { setGranting(false); refresh(); }} />}
    </section>
  );
}
