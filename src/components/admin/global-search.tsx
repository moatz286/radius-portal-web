'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { searchAll } from '@/lib/admin-api';
import { toWesternDigits } from '@/lib/trx';
import { Link } from '@/i18n/navigation';
import { Card, TextField } from '@/components/ui/ui';
import { useScope } from './auth';

const link = 'block py-1 text-emerald-800 underline dark:text-emerald-300';

/** One box over subscribers, cards, resellers and tickets, at the top of every back-office page. */
export function GlobalSearch() {
  const t = useTranslations('Admin.search');
  const { tenantId, user } = useScope();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQ(toWesternDigits(text).trim()), 300);
    return () => clearTimeout(id);
  }, [text]);
  // A platform operator picks a provider first; until then there is nothing to search.
  const enabled = q.length >= 2 && (user.role !== 'SUPER_ADMIN' || !!tenantId);
  const res = useQuery({ queryKey: ['search', tenantId, q], queryFn: () => searchAll(q, tenantId), enabled, staleTime: 15_000 });
  const d = res.data;
  const none = d && !d.subscribers.length && !d.vouchers.length && !d.resellers.length && !d.tickets.length;
  const close = () => setText('');
  return (
    <div role="search" className="flex flex-col gap-2">
      <TextField label={t('label')} type="search" value={text} maxLength={60} onChange={(e) => setText(e.target.value)} hint={t('hint')} />
      {enabled && d && (
        <Card className="flex flex-col gap-2 text-sm" aria-live="polite">
          {none && <p>{t('none')}</p>}
          {d.subscribers.length > 0 && (
            <section>
              <h3 className="font-semibold">{t('subscribers')}</h3>
              <ul>{d.subscribers.map((s) => <li key={s.id}><Link href={`/subscribers/${s.id}`} onClick={close} className={link}>{s.fullName} · <bdi dir="ltr">{s.username}</bdi>{s.phone ? <> · <bdi dir="ltr">{s.phone}</bdi></> : null}</Link></li>)}</ul>
            </section>
          )}
          {d.vouchers.length > 0 && (
            <section>
              <h3 className="font-semibold">{t('vouchers')}</h3>
              <ul>{d.vouchers.map((v) => <li key={v.code}><Link href="/vouchers" onClick={close} className={link}><bdi dir="ltr" className="font-mono">{v.code}</bdi>{v.planName ? ` · ${v.planName}` : ''}</Link></li>)}</ul>
            </section>
          )}
          {d.resellers.length > 0 && (
            <section>
              <h3 className="font-semibold">{t('resellers')}</h3>
              <ul>{d.resellers.map((r) => <li key={r.id}><Link href="/resellers" onClick={close} className={link}>{r.name}</Link></li>)}</ul>
            </section>
          )}
          {d.tickets.length > 0 && (
            <section>
              <h3 className="font-semibold">{t('tickets')}</h3>
              <ul>{d.tickets.map((x) => <li key={x.id}><Link href="/support" onClick={close} className={link}>{x.subject}</Link></li>)}</ul>
            </section>
          )}
        </Card>
      )}
    </div>
  );
}
