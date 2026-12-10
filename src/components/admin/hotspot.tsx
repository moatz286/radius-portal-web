'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { createAnnouncement, deleteAnnouncement, getHotspot, getStorefront, getWalledGardenScript, listAnnouncements, updateAnnouncement, updateHotspot, updateStorefront } from '@/lib/admin-api';
import type { Announcement, HotspotSettings, StorefrontSettings } from '@/lib/admin-types';
import { downloadText } from '@/lib/csv';
import { formatDateTime } from '@/lib/khartoum';
import { Modal } from '@/components/ui/modal';
import { ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, TextField } from '@/components/ui/ui';
import { useMe, useScope } from './auth';
import { NeedsTenant } from './shell';

const area = 'rounded-xl border border-zinc-300 bg-white px-3 py-2 text-base font-normal dark:border-zinc-700 dark:bg-zinc-900';

function HotspotCard({ data, owner }: { data: HotspotSettings; owner: boolean }) {
  const t = useTranslations('Admin.hotspot');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [f, setF] = useState({ title: data.title, welcome: data.welcome, logoUrl: data.logoUrl ?? '', primaryColor: data.primaryColor, supportPhone: data.supportPhone ?? '', terms: data.terms ?? '', walled: data.walledGarden.join('\n') });
  const [saved, setSaved] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => { setSaved(false); setF((s) => ({ ...s, [k]: v })); };
  const save = useMutation({
    mutationFn: () =>
      updateHotspot({
        tenantId, title: f.title.trim(), welcome: f.welcome.trim(), logoUrl: f.logoUrl.trim() || null, primaryColor: f.primaryColor, supportPhone: f.supportPhone.trim() || null, terms: f.terms.trim() || null,
        walledGarden: f.walled.split(/\s+/).map((h) => h.trim()).filter(Boolean),
      }),
    onSuccess: () => { setSaved(true); void qc.invalidateQueries({ queryKey: ['hotspot'] }); },
  });
  const script = useMutation({ mutationFn: () => getWalledGardenScript(tenantId), onSuccess: (text) => downloadText('walled-garden.rsc', text) });
  return (
    <Card>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (owner) save.mutate(); }}>
        <h2 className="text-lg font-semibold">{t('page')}</h2>
        {!owner && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('ownerOnly')}</p>}
        <fieldset disabled={!owner} className="flex flex-col gap-3">
          <TextField label={t('titleField')} value={f.title} maxLength={80} onChange={(e) => set('title')(e.target.value)} />
          <label className="flex flex-col gap-1 text-sm font-medium">{t('welcome')}<textarea rows={3} maxLength={500} value={f.welcome} onChange={(e) => set('welcome')(e.target.value)} className={area} /></label>
          <TextField label={t('logo')} type="url" ltr value={f.logoUrl} maxLength={500} onChange={(e) => set('logoUrl')(e.target.value)} />
          <label className="flex items-center gap-3 text-sm font-medium">{t('color')}<input type="color" value={f.primaryColor} onChange={(e) => set('primaryColor')(e.target.value)} /></label>
          <TextField label={t('support')} type="tel" ltr value={f.supportPhone} maxLength={30} onChange={(e) => set('supportPhone')(e.target.value)} />
          <label className="flex flex-col gap-1 text-sm font-medium">{t('terms')}<textarea rows={3} maxLength={2000} value={f.terms} onChange={(e) => set('terms')(e.target.value)} className={area} /></label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t('walled')}
            <textarea dir="ltr" rows={4} value={f.walled} onChange={(e) => set('walled')(e.target.value)} className={area} />
            <span className="text-xs font-normal text-zinc-600 dark:text-zinc-400">{t('walledHint')}</span>
          </label>
        </fieldset>
        <InlineError error={save.error ?? script.error} />
        {saved && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{tc('actions.saved')}</p>}
        <div className="flex flex-wrap gap-2">
          {owner && <Button type="submit" disabled={save.isPending}>{tc('actions.save')}</Button>}
          <Button variant="secondary" onClick={() => script.mutate()} disabled={script.isPending}>{t('downloadScript')}</Button>
        </div>
      </form>
    </Card>
  );
}

function AnnouncementForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Admin.hotspot');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const save = useMutation({
    mutationFn: () => createAnnouncement({ tenantId, title: title.trim(), body: body.trim(), startsAt: startsAt ? new Date(startsAt).toISOString() : undefined, endsAt: endsAt ? new Date(endsAt).toISOString() : undefined }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['announcements'] }); onClose(); },
  });
  return (
    <Modal title={t('newAnnouncement')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (title.trim() && body.trim()) save.mutate(); }}>
        <TextField label={t('announcementTitle')} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        <label className="flex flex-col gap-1 text-sm font-medium">{t('announcementBody')}<textarea rows={3} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} className={area} /></label>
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

function AnnouncementRow({ a }: { a: Announcement }) {
  const t = useTranslations('Admin.hotspot');
  const locale = useLocale();
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: ['announcements'] });
  const toggle = useMutation({ mutationFn: () => updateAnnouncement(a.id, { isActive: !a.isActive }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: () => deleteAnnouncement(a.id), onSuccess: refresh });
  return (
    <li>
      <Card className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">{a.title}</p>
          <Badge tone={a.live ? 'good' : 'neutral'}>{a.live ? t('live') : a.isActive ? t('scheduled') : t('off')}</Badge>
        </div>
        <p className="text-sm">{a.body}</p>
        {(a.startsAt || a.endsAt) && <p className="text-xs text-zinc-600 dark:text-zinc-400">{a.startsAt ? formatDateTime(a.startsAt, locale) : '…'} – {a.endsAt ? formatDateTime(a.endsAt, locale) : '…'}</p>}
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => toggle.mutate()} disabled={toggle.isPending}>{a.isActive ? t('turnOff') : t('turnOn')}</Button>
          <Button variant="secondary" onClick={() => remove.mutate()} disabled={remove.isPending}>{t('delete')}</Button>
        </div>
        <InlineError error={toggle.error ?? remove.error} />
      </Card>
    </li>
  );
}

function Announcements() {
  const t = useTranslations('Admin.hotspot');
  const { tenantId } = useScope();
  const [adding, setAdding] = useState(false);
  const q = useQuery({ queryKey: ['announcements', tenantId], queryFn: () => listAnnouncements(tenantId) });
  return (
    <section aria-labelledby="ann-h" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id="ann-h" className="text-lg font-semibold">{t('announcements')}</h2>
        <Button onClick={() => setAdding(true)}>{t('newAnnouncement')}</Button>
      </div>
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('noAnnouncements')}</p>}
      <ul className="flex flex-col gap-2">{q.data?.map((a) => <AnnouncementRow key={a.id} a={a} />)}</ul>
      {adding && <AnnouncementForm onClose={() => setAdding(false)} />}
    </section>
  );
}

function StoreCard({ data, owner }: { data: StorefrontSettings; owner: boolean }) {
  const t = useTranslations('Admin.hotspot');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [f, setF] = useState({ enabled: data.enabled, title: data.title, description: data.description, logoUrl: data.logoUrl ?? '', primaryColor: data.primaryColor, contactPhone: data.contactPhone ?? '', whatsapp: data.whatsapp ?? '' });
  const [saved, setSaved] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setSaved(false); setF((s) => ({ ...s, [k]: v })); };
  const save = useMutation({
    mutationFn: () => updateStorefront({ tenantId, enabled: f.enabled, title: f.title.trim(), description: f.description.trim(), logoUrl: f.logoUrl.trim() || null, primaryColor: f.primaryColor, contactPhone: f.contactPhone.trim() || null, whatsapp: f.whatsapp.trim() || null }),
    onSuccess: () => { setSaved(true); void qc.invalidateQueries({ queryKey: ['storefront'] }); },
  });
  return (
    <Card>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (owner) save.mutate(); }}>
        <h2 className="text-lg font-semibold">{t('store')}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{owner ? t('storeHint') : t('ownerOnly')}</p>
        <fieldset disabled={!owner} className="flex flex-col gap-3">
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={f.enabled} onChange={(e) => set('enabled', e.target.checked)} />{t('storeOn')}</label>
          <TextField label={t('titleField')} value={f.title} maxLength={80} onChange={(e) => set('title', e.target.value)} />
          <label className="flex flex-col gap-1 text-sm font-medium">{t('description')}<textarea rows={3} maxLength={600} value={f.description} onChange={(e) => set('description', e.target.value)} className={area} /></label>
          <TextField label={t('logo')} type="url" ltr value={f.logoUrl} maxLength={500} onChange={(e) => set('logoUrl', e.target.value)} />
          <label className="flex items-center gap-3 text-sm font-medium">{t('color')}<input type="color" value={f.primaryColor} onChange={(e) => set('primaryColor', e.target.value)} /></label>
          <TextField label={t('contactPhone')} type="tel" ltr value={f.contactPhone} maxLength={20} onChange={(e) => set('contactPhone', e.target.value)} />
          <TextField label={t('whatsapp')} type="tel" ltr value={f.whatsapp} maxLength={20} onChange={(e) => set('whatsapp', e.target.value)} />
        </fieldset>
        <InlineError error={save.error} />
        {saved && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{tc('actions.saved')}</p>}
        {owner && <Button type="submit" disabled={save.isPending} className="self-start">{tc('actions.save')}</Button>}
      </form>
    </Card>
  );
}

function Hotspot() {
  const t = useTranslations('Admin.hotspot');
  const { tenantId } = useScope();
  const me = useMe();
  const owner = me.data?.role === 'SUPER_ADMIN';
  const hs = useQuery({ queryKey: ['hotspot', tenantId], queryFn: () => getHotspot(tenantId) });
  const store = useQuery({ queryKey: ['storefront', tenantId], queryFn: () => getStorefront(tenantId) });
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      {(hs.isPending || store.isPending) && <LoadingBlock />}
      {hs.error && <ErrorState error={hs.error} onRetry={() => void hs.refetch()} />}
      {hs.data && <HotspotCard key={JSON.stringify(hs.data)} data={hs.data} owner={owner} />}
      <Announcements />
      {store.data && <StoreCard key={JSON.stringify(store.data)} data={store.data} owner={owner} />}
    </>
  );
}

export function HotspotScreen() {
  return (
    <NeedsTenant>
      <Hotspot />
    </NeedsTenant>
  );
}
