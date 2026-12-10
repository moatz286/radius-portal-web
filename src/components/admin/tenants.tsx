'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { createTenant, deleteTenant, getLimits, listPlatformOwners, listTenants, moveTenant, setTenantLimits, updateTenant } from '@/lib/admin-api';
import type { Tenant } from '@/lib/admin-types';
import { formatDateTime } from '@/lib/khartoum';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { BillingModal } from './billing';
import { ImpersonateModal } from './impersonation';

function CreateTenant({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Admin.tenants');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('SDG');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const slugOk = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug);
  const valid = slugOk && name.trim() && /^[A-Za-z]{3}$/.test(currency) && /.+@.+\..+/.test(email) && password.length >= 12;
  const make = useMutation({
    mutationFn: () => createTenant({ slug, name: name.trim(), currency: currency.toUpperCase(), admin: { email: email.trim(), password } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tenants'] });
      onClose();
    },
  });
  return (
    <Modal title={t('create')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) make.mutate(); }}>
        <TextField label={t('name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
        <TextField label={t('slug')} hint={t('slugHint')} ltr value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 40))} error={slug && !slugOk ? t('slugHint') : null} />
        <TextField label={t('currency')} ltr value={currency} onChange={(e) => setCurrency(e.target.value.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase())} />
        <TextField label={t('adminEmail')} type="email" ltr autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label={t('adminPassword')} hint={t('passwordHint')} type="password" ltr autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={password && password.length < 12 ? t('passwordHint') : null} />
        <InlineError error={make.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!valid || make.isPending}>{t('create')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function LimitsModal({ tn, onClose }: { tn: Tenant; onClose: () => void }) {
  const t = useTranslations('Admin.tenants.limits');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const cur = useQuery({ queryKey: ['limits', tn.id], queryFn: () => getLimits(tn.id) });
  const [f, setF] = useState<{ subscribers: string; servers: string; cardsPerMonth: string } | null>(null);
  const v = f ?? { subscribers: cur.data?.limits.subscribers?.toString() ?? '', servers: cur.data?.limits.servers?.toString() ?? '', cardsPerMonth: cur.data?.limits.cardsPerMonth?.toString() ?? '' };
  const num = (s: string) => (s.trim() === '' ? null : /^\d{1,9}$/.test(s.trim()) ? Number(s.trim()) : NaN);
  const parsed = { subscribers: num(v.subscribers), servers: num(v.servers), cardsPerMonth: num(v.cardsPerMonth) };
  const valid = Object.values(parsed).every((x) => x === null || !Number.isNaN(x));
  const save = useMutation({
    mutationFn: () => setTenantLimits(tn.id, parsed as { subscribers: number | null; servers: number | null; cardsPerMonth: number | null }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['limits'] });
      onClose();
    },
  });
  const field = (k: 'subscribers' | 'servers' | 'cardsPerMonth', used: number | undefined) => (
    <TextField label={t(k)} hint={used === undefined ? undefined : t('inUse', { used })} inputMode="numeric" ltr placeholder={t('unlimited')} value={v[k]} onChange={(e) => setF({ ...v, [k]: e.target.value })} />
  );
  return (
    <Modal title={t('title', { name: tn.name })} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('help')}</p>
        {cur.isPending && <LoadingBlock rows={1} />}
        {cur.error && <ErrorState error={cur.error} onRetry={() => void cur.refetch()} />}
        {cur.data && (
          <>
            {field('subscribers', cur.data.usage.subscribers)}
            {field('servers', cur.data.usage.servers)}
            {field('cardsPerMonth', cur.data.usage.cardsPerMonth)}
          </>
        )}
        {!valid && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{t('invalid')}</p>}
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!cur.data || !valid || save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function MoveModal({ tn, onClose }: { tn: Tenant; onClose: () => void }) {
  const t = useTranslations('Admin.tenants');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { user } = useScope();
  const owners = useQuery({ queryKey: ['platform-owners'], queryFn: listPlatformOwners });
  const others = owners.data?.filter((o) => o.id !== user.id) ?? [];
  const [to, setTo] = useState('');
  const target = to || others[0]?.id || '';
  const move = useMutation({
    mutationFn: () => moveTenant(tn.id, target),
    onSuccess: () => {
      void qc.invalidateQueries();
      onClose();
    },
  });
  return (
    <Modal title={t('moveTitle', { name: tn.name })} onClose={onClose} closeLabel={tc('actions.close')}>
      <div className="flex flex-col gap-3">
        <p className="text-sm">{t('moveBody')}</p>
        {owners.isPending && <LoadingBlock rows={1} />}
        {owners.error && <ErrorState error={owners.error} onRetry={() => void owners.refetch()} />}
        {owners.data && (
          <SelectField label={t('moveTo')} value={target} onChange={(e) => setTo(e.target.value)}>
            {others.map((o) => <option key={o.id} value={o.id}>{o.email}</option>)}
          </SelectField>
        )}
        <InlineError error={move.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button onClick={() => move.mutate()} disabled={!target || move.isPending}>{t('moveConfirm')}</Button>
        </div>
      </div>
    </Modal>
  );
}

function DeleteModal({ tn, onClose }: { tn: Tenant; onClose: () => void }) {
  const t = useTranslations('Admin.tenants');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId, setTenantId } = useScope();
  const remove = useMutation({
    mutationFn: () => deleteTenant(tn.id),
    onSuccess: () => {
      if (tenantId === tn.id) setTenantId(undefined);
      void qc.invalidateQueries();
      onClose();
    },
  });
  return (
    <Modal title={t('deleteTitle', { name: tn.name })} onClose={onClose} closeLabel={tc('actions.close')}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">{t('deleteBody')}</p>
        <InlineError error={remove.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button variant="danger" onClick={() => remove.mutate()} disabled={remove.isPending}>{t('deleteConfirm')}</Button>
        </div>
      </div>
    </Modal>
  );
}

function Row({ tn }: { tn: Tenant }) {
  const t = useTranslations('Admin.tenants');
  const tc = useTranslations('Admin');
  const locale = useLocale();
  const qc = useQueryClient();
  const { tenantId, setTenantId } = useScope();
  const [confirm, setConfirm] = useState(false);
  const [limiting, setLimiting] = useState(false);
  const [billing, setBilling] = useState(false);
  const [moving, setMoving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [impersonating, setImpersonating] = useState(false);
  const next = tn.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
  const flip = useMutation({
    mutationFn: () => updateTenant(tn.id, { status: next }),
    onSuccess: () => {
      setConfirm(false);
      void qc.invalidateQueries({ queryKey: ['tenants'] });
    },
  });
  return (
    <li>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{tn.name}</p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            <bdi dir="ltr" className="font-mono">{tn.slug}</bdi> · {tn.currency} · {formatDateTime(tn.createdAt, locale)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={tn.status === 'ACTIVE' ? 'good' : 'bad'}>{t(`status.${tn.status}`)}</Badge>
          <Button variant={tenantId === tn.id ? 'primary' : 'secondary'} onClick={() => setTenantId(tn.id)} aria-pressed={tenantId === tn.id}>
            {tenantId === tn.id ? t('working') : t('workIn')}
          </Button>
          <Button variant="secondary" onClick={() => setBilling(true)}>{t('billing')}</Button>
          <Button variant="secondary" onClick={() => setLimiting(true)}>{t('limits.open')}</Button>
          <Button variant="secondary" onClick={() => setConfirm(true)}>{next === 'SUSPENDED' ? t('suspend') : t('activate')}</Button>
          <Button variant="secondary" onClick={() => setImpersonating(true)} disabled={tn.status !== 'ACTIVE'}>{t('impersonate')}</Button>
          <Button variant="secondary" onClick={() => setMoving(true)}>{t('move')}</Button>
          <Button variant="secondary" onClick={() => setDeleting(true)}>{t('delete')}</Button>
        </div>
      </Card>
      {impersonating && <ImpersonateModal tn={tn} onClose={() => setImpersonating(false)} />}
      {moving && <MoveModal tn={tn} onClose={() => setMoving(false)} />}
      {deleting && <DeleteModal tn={tn} onClose={() => setDeleting(false)} />}
      {billing && <BillingModal tn={tn} onClose={() => setBilling(false)} />}
      {limiting && <LimitsModal tn={tn} onClose={() => setLimiting(false)} />}
      {confirm && (
        <Modal title={next === 'SUSPENDED' ? t('suspendTitle') : t('activateTitle')} onClose={() => setConfirm(false)} closeLabel={tc('actions.close')}>
          <div className="flex flex-col gap-4">
            <p className="text-sm">{next === 'SUSPENDED' ? t('suspendBody', { name: tn.name }) : t('activateBody', { name: tn.name })}</p>
            <InlineError error={flip.error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirm(false)}>{tc('actions.cancel')}</Button>
              <Button variant={next === 'SUSPENDED' ? 'danger' : 'primary'} onClick={() => flip.mutate()} disabled={flip.isPending}>
                {next === 'SUSPENDED' ? t('suspend') : t('activate')}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </li>
  );
}

export function TenantsScreen() {
  const t = useTranslations('Admin.tenants');
  const tg = useTranslations('Admin.shell');
  const { user } = useScope();
  const [creating, setCreating] = useState(false);
  const q = useQuery({ queryKey: ['tenants'], queryFn: listTenants, enabled: user.role === 'SUPER_ADMIN' });
  // Only the platform operator manages providers. The menu hides this page for others and the API refuses them anyway.
  if (user.role !== 'SUPER_ADMIN') return <EmptyState title={tg('forbidden')} />;
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={<Button onClick={() => setCreating(true)}>{t('create')}</Button>} />
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} />}
      <ul className="flex flex-col gap-2">{q.data?.map((x) => <Row key={x.id} tn={x} />)}</ul>
      {creating && <CreateTenant onClose={() => setCreating(false)} />}
    </>
  );
}
