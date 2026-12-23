'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { listAllTiers, saveTier } from '@/lib/admin-api';
import { formatMoney } from '@/lib/format';
import { toWesternDigits } from '@/lib/trx';
import { tierName, type PlatformTier } from '@/lib/platform-tiers';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, TextField } from '@/components/ui/ui';

const COUNTS = ['subscribers', 'servers', 'cards', 'giftSubscribers', 'giftCards'] as const;
const isGift = (k: (typeof COUNTS)[number]) => k.startsWith('gift');

function TierForm({ tier, codes, onClose }: { tier: PlatformTier | null; codes: string[]; onClose: () => void }) {
  const t = useTranslations('Admin.tiers');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const [code, setCode] = useState(tier?.code ?? '');
  const [nameAr, setNameAr] = useState(tier?.nameAr ?? '');
  const [nameEn, setNameEn] = useState(tier?.nameEn ?? '');
  const [price, setPrice] = useState(tier?.price ?? '');
  const [n, setN] = useState<Record<(typeof COUNTS)[number], string>>({
    subscribers: String(tier?.subscribers ?? ''), servers: String(tier?.servers ?? '1'), cards: String(tier?.cards ?? ''), giftSubscribers: String(tier?.giftSubscribers ?? '0'), giftCards: String(tier?.giftCards ?? '0'),
  });
  const [isActive, setActive] = useState(tier?.isActive ?? true);
  const countOk = (k: (typeof COUNTS)[number]) => /^\d{1,8}$/.test(n[k]) && Number(n[k]) >= (isGift(k) ? 0 : 1);
  const priceOk = /^\d{1,9}(\.\d{1,2})?$/.test(price);
  // Saving a code that exists would replace that package, so a new one needs a new code.
  const taken = !tier && codes.includes(code);
  const valid = /^[A-Z0-9_]{2,40}$/.test(code) && !taken && nameAr.trim() && nameEn.trim() && priceOk && COUNTS.every(countOk);
  const save = useMutation({
    mutationFn: () => saveTier(code, {
      nameAr: nameAr.trim(), nameEn: nameEn.trim(), price: Number(price), isActive,
      subscribers: Number(n.subscribers), servers: Number(n.servers), cards: Number(n.cards), giftSubscribers: Number(n.giftSubscribers), giftCards: Number(n.giftCards),
    }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['platform-tiers'] }); onClose(); },
  });
  return (
    <Modal title={tier ? t('edit') : t('add')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
        <TextField label={t('code')} hint={t('codeHint')} ltr disabled={!!tier} maxLength={40} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))} error={taken ? t('codeTaken') : null} />
        <TextField label={t('nameAr')} dir="rtl" maxLength={80} value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
        <TextField label={t('nameEn')} ltr maxLength={80} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        <TextField label={t('price')} hint={t('priceHint')} ltr inputMode="decimal" value={price} onChange={(e) => setPrice(toWesternDigits(e.target.value).trim())} error={price && !priceOk ? t('invalid') : null} />
        <div className="grid grid-cols-2 gap-3">
          {COUNTS.map((k) => <TextField key={k} label={t(k)} ltr inputMode="numeric" value={n[k]} onChange={(e) => setN({ ...n, [k]: toWesternDigits(e.target.value).trim() })} error={n[k] && !countOk(k) ? t('invalid') : null} />)}
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={isActive} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5" />{t('offered')}</label>
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!valid || save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** The platform owner's page for the packages providers sign up to. */
export function PlatformTiersScreen() {
  const t = useTranslations('Admin.tiers');
  const locale = useLocale();
  const q = useQuery({ queryKey: ['platform-tiers'], queryFn: listAllTiers });
  const [form, setForm] = useState<PlatformTier | 'new' | null>(null);
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={<Button disabled={!q.data} onClick={() => setForm('new')}>{t('add')}</Button>} />
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} />}
      <ul className="grid gap-2 md:grid-cols-2">
        {q.data?.map((x) => (
          <li key={x.code}>
            <Card className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{tierName(x, locale)} <bdi dir="ltr" className="text-sm font-normal text-zinc-600 dark:text-zinc-400">{x.code}</bdi></p>
                <Badge tone={x.isActive ? 'good' : 'neutral'}>{x.isActive ? t('on') : t('off')}</Badge>
              </div>
              <p className="text-lg font-semibold">{formatMoney(x.price, locale)}</p>
              <p className="text-sm">{t('line', { subscribers: x.subscribers, giftSubscribers: x.giftSubscribers, cards: x.cards, giftCards: x.giftCards, servers: x.servers })}</p>
              <Button variant="secondary" className="self-start" onClick={() => setForm(x)}>{t('edit')}</Button>
            </Card>
          </li>
        ))}
      </ul>
      {form && <TierForm tier={form === 'new' ? null : form} codes={q.data?.map((x) => x.code) ?? []} onClose={() => setForm(null)} />}
    </>
  );
}
