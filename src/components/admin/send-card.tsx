'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { sendCards } from '@/lib/admin-api';
import { toWesternDigits } from '@/lib/trx';
import { Modal } from '@/components/ui/modal';
import { InlineError } from '@/components/ui/states';
import { Button, TextField } from '@/components/ui/ui';
import { useScope } from './auth';

/** Texts one or more cards to a customer's phone, through the provider's SMS / WhatsApp gateway. */
export function SendCard({ codes }: { codes: string[] }) {
  const t = useTranslations('Admin.sendCard');
  const tc = useTranslations('Admin');
  const { tenantId } = useScope();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const send = useMutation({ mutationFn: () => sendCards({ tenantId, codes, phone: phone.trim() }) });
  const close = () => {
    setOpen(false);
    send.reset();
  };
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>{t('button')}</Button>
      {open && (
        <Modal title={t('title')} onClose={close} closeLabel={tc('actions.close')}>
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (phone.trim() && !send.isPending) send.mutate(); }}>
            <TextField label={t('phone')} type="tel" ltr value={phone} maxLength={30} onChange={(e) => setPhone(toWesternDigits(e.target.value))} />
            <InlineError error={send.error} />
            {send.data?.status === 'SENT' && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{t('sent', { phone: send.data.phone ?? phone })}</p>}
            {send.data && send.data.status !== 'SENT' && <p role="status" className="text-sm text-amber-800 dark:text-amber-300">{t('waiting')}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={close}>{tc('actions.close')}</Button>
              <Button type="submit" disabled={!phone.trim() || send.isPending}>{t('send')}</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
