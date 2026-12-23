'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { createNas, deleteNas, getProvision, listNas, listNasGroups, rotateNasSecret, updateNas, type DeviceChanges } from '@/lib/admin-api';
import { ApiError } from '@/lib/api-client';
import type { CreatedDevice, DeviceHealthStatus, DeviceSecret, NasDevice } from '@/lib/admin-types';
import { describeDuration } from '@/lib/format';
import { toWesternDigits } from '@/lib/trx';
import { formatDateTime } from '@/lib/khartoum';
import { CopyButton } from '@/components/portal/copy-button';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { DeviceGroupsCard } from './device-groups';
import { NeedsTenant } from './shell';

const TONE: Record<DeviceHealthStatus, 'good' | 'warn' | 'bad' | 'neutral'> = { online: 'good', degraded: 'warn', offline: 'bad', unknown: 'neutral', disabled: 'neutral' };
const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const WG_KEY = /^[A-Za-z0-9+/]{43}=$/;
/** The reasons the API gives for a health status that this screen has words for. Any other reason is shown as it is. */
const KNOWN_REASONS = ['no_data', 'probe_ok', 'accounting_recent', 'high_cpu', 'commands_failing', 'probe_failed', 'stale', 'tunnel_down', 'tunnel_never', 'login_refused', 'switched_off'];
const isRouterAdmin = (user: string) => /^admin$/i.test(user.trim());

function Uptime({ seconds }: { seconds: number }) {
  const u = useTranslations('Admin.units');
  const d = describeDuration(seconds);
  return <>{u(d.unit, { count: d.count })}</>;
}

function Script({ script, missing }: { script: string; missing: string[] }) {
  const t = useTranslations('Admin.devices');
  return (
    <div className="flex flex-col gap-2">
      {missing.length > 0 && (
        <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          {t('missingSettings')} <bdi dir="ltr" className="font-mono">{missing.join(', ')}</bdi>
        </p>
      )}
      <pre dir="ltr" data-testid="script" className="max-h-72 overflow-auto overscroll-contain rounded-xl bg-zinc-100 p-3 text-start text-xs dark:bg-zinc-800">{script}</pre>
      <CopyButton value={script} label={t('script')} />
    </div>
  );
}

/** The RADIUS secret is shown here once and never again: the API has no call that reads it. */
function SecretReveal({ secret, intro, onClose }: { secret: DeviceSecret; intro: string; onClose: () => void }) {
  const t = useTranslations('Admin.devices');
  const tc = useTranslations('Admin');
  return (
    <Modal title={t('secretTitle')} onClose={onClose} closeLabel={tc('actions.close')}>
      <div className="flex flex-col gap-3">
        <p className="text-sm">{intro}</p>
        <p className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-100">{t('secretOnce')}</p>
        <div className="flex items-center justify-between gap-3">
          <output dir="ltr" data-testid="radius-secret" className="select-all break-all font-mono text-lg font-bold">{secret.radiusSecret}</output>
          <CopyButton value={secret.radiusSecret} label={t('secret')} />
        </div>
        <h3 className="font-semibold">{t('script')}</h3>
        <Script script={secret.routerosScript} missing={secret.missingSettings} />
        <div className="flex justify-end">
          <Button onClick={onClose}>{t('savedIt')}</Button>
        </div>
      </div>
    </Modal>
  );
}

function ProvisionModal({ device, onClose }: { device: NasDevice; onClose: () => void }) {
  const t = useTranslations('Admin.devices');
  const tc = useTranslations('Admin');
  const q = useQuery({ queryKey: ['provision', device.id], queryFn: () => getProvision(device.id), gcTime: 0 });
  return (
    <Modal title={t('provisionTitle', { name: device.shortname })} onClose={onClose} closeLabel={tc('actions.close')}>
      <div className="flex flex-col gap-3">
        <p className="text-sm">{t('provisionHelp')}</p>
        {q.isPending && <LoadingBlock rows={2} />}
        {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
        {q.data && <Script script={q.data.routerosScript} missing={q.data.missingSettings} />}
      </div>
    </Modal>
  );
}

function DeviceForm({ device, onClose, onCreated }: { device: NasDevice | null; onClose: () => void; onCreated: (d: CreatedDevice) => void }) {
  const t = useTranslations('Admin.devices');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const editing = !!device;
  const [shortname, setShortname] = useState(device?.shortname ?? '');
  const [tunnelIp, setTunnelIp] = useState(device?.tunnelIp ?? '');
  const [key, setKey] = useState(device?.wgPublicKey ?? '');
  // A new router needs only a name: the server makes its key and address and puts them in the script. Own key is for the few who already have one.
  const [own, setOwn] = useState(false);
  const manual = editing || own;
  const [description, setDescription] = useState(device?.description ?? '');
  const [apiUser, setApiUser] = useState(device?.apiUser ?? '');
  const [apiPassword, setApiPassword] = useState('');
  const [removePassword, setRemovePassword] = useState(false);
  const [apiPort, setApiPort] = useState(String(device?.apiPort ?? 8729));
  const [active, setActive] = useState(device?.isActive ?? true);
  const [groupId, setGroupId] = useState(device?.groupId ?? '');
  const groups = useQuery({ queryKey: ['nas-groups', tenantId], queryFn: () => listNasGroups(tenantId) });
  const port = Number(toWesternDigits(apiPort));
  const portOk = Number.isInteger(port) && port >= 1 && port <= 65535;
  const keyOk = !manual || WG_KEY.test(key.trim());
  const ipOk = !manual || editing || IPV4.test(tunnelIp.trim());
  const passwordNeedsUser = !!apiPassword && !apiUser.trim();
  const adminUser = isRouterAdmin(apiUser);
  const valid = !!shortname.trim() && keyOk && ipOk && portOk && !passwordNeedsUser && !adminUser;

  const save = useMutation({
    mutationFn: async () => {
      if (!device) {
        return createNas({
          tenantId, shortname: shortname.trim(), ...(own && { tunnelIp: tunnelIp.trim(), wgPublicKey: key.trim() }), description: description.trim() || undefined, groupId: groupId || undefined,
          apiUser: apiUser.trim() || undefined, apiPassword: apiPassword || undefined, apiPort: port,
        });
      }
      // Only what changed is sent. The tunnel address is the device's identity and cannot be changed.
      const c: DeviceChanges = {};
      if (shortname.trim() !== device.shortname) c.shortname = shortname.trim();
      if (key.trim() !== device.wgPublicKey) c.wgPublicKey = key.trim();
      if ((description.trim() || null) !== device.description) c.description = description.trim() || null;
      if ((apiUser.trim() || null) !== device.apiUser) c.apiUser = apiUser.trim() || null;
      if (removePassword) c.apiPassword = null;
      else if (apiPassword) c.apiPassword = apiPassword;
      if (port !== device.apiPort) c.apiPort = port;
      if (active !== device.isActive) c.isActive = active;
      if ((groupId || null) !== (device.groupId ?? null)) c.groupId = groupId || null;
      if (Object.keys(c).length === 0) return null;
      return updateNas(device.id, c);
    },
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['nas'] });
      if (r && !device) onCreated(r as CreatedDevice);
      else onClose();
    },
  });
  const duplicate = save.error instanceof ApiError && save.error.status === 409;

  return (
    <Modal title={editing ? t('edit') : t('add')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
        <TextField label={t('name')} value={shortname} maxLength={60} onChange={(e) => setShortname(e.target.value)} />
        {!editing && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} className="h-5 w-5" />
            {t('ownKey')}
          </label>
        )}
        {manual && (
          <>
            <TextField label={t('tunnelIp')} hint={editing ? t('tunnelIpFixed') : t('tunnelIpHint')} ltr inputMode="decimal" disabled={editing} value={tunnelIp} onChange={(e) => setTunnelIp(toWesternDigits(e.target.value).replace(/[^\d.]/g, ''))} error={tunnelIp && !ipOk ? t('tunnelIpHint') : null} />
            <TextField label={t('wgKey')} hint={t('wgKeyHint')} ltr value={key} onChange={(e) => setKey(e.target.value)} error={key && !keyOk ? t('wgKeyHint') : null} />
          </>
        )}
        <TextField label={t('description')} value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} />
        {(groups.data?.length ?? 0) > 0 && (
          <SelectField label={t('group')} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            <option value="">{t('noGroup')}</option>
            {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </SelectField>
        )}
        <fieldset className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <legend className="px-1 text-sm font-medium">{t('apiLogin')}</legend>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('apiLoginHint')}</p>
          <TextField label={t('apiUser')} ltr autoComplete="off" value={apiUser} onChange={(e) => setApiUser(e.target.value)} error={adminUser ? t('apiUserAdmin') : null} />
          <TextField label={t('apiPassword')} hint={editing && device.hasApiPassword ? t('apiPasswordKeep') : undefined} type="password" ltr autoComplete="new-password" disabled={removePassword} value={apiPassword} onChange={(e) => setApiPassword(e.target.value)} error={passwordNeedsUser ? t('apiPasswordNeedsUser') : null} />
          {editing && device.hasApiPassword && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={removePassword} onChange={(e) => setRemovePassword(e.target.checked)} className="h-5 w-5" />
              {t('removePassword')}
            </label>
          )}
          <TextField label={t('apiPort')} inputMode="numeric" ltr value={apiPort} onChange={(e) => setApiPort(e.target.value)} error={apiPort && !portOk ? t('apiPortHint') : null} />
        </fieldset>
        {editing && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5" />
            {t('active')}
          </label>
        )}
        {editing && !active && device.isActive && <p className="text-sm text-amber-800 dark:text-amber-300">{t('deactivateNote')}</p>}
        {duplicate ? <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{t('duplicate')}</p> : <InlineError error={save.error} />}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!valid || save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Row({ d, onEdit, onScript, onRotate, onDelete }: { d: NasDevice; onEdit: () => void; onScript: () => void; onRotate: () => void; onDelete: () => void }) {
  const t = useTranslations('Admin.devices');
  const locale = useLocale();
  const p = d.probe;
  const reason = KNOWN_REASONS.includes(d.health.reason) ? t(`reason.${d.health.reason}` as 'reason.no_data') : d.health.reason;
  return (
    <li>
      <Card className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold"><bdi dir="ltr">{d.shortname}</bdi></p>
          <Badge tone={TONE[d.health.status]}>{t(`health.${d.health.status}`)}</Badge>
        </div>
        <p dir="ltr" className="text-start font-mono text-sm">{d.tunnelIp}</p>
        {d.description && <p className="text-sm text-zinc-600 dark:text-zinc-400">{d.description}</p>}
        {d.groupName && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('inGroup', { name: d.groupName })}</p>}
        <p className="text-xs text-zinc-600 dark:text-zinc-400" data-testid="reason">{reason}</p>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm md:grid-cols-4">
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('lastProbe')}</dt><dd>{p.at ? formatDateTime(p.at, locale) : t('never')}{p.at && p.ok === false && <> · <span className="font-medium text-red-700 dark:text-red-400">{t('probeFailed')}</span></>}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('version')}</dt><dd><bdi dir="ltr">{p.version ?? '—'}</bdi></dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('board')}</dt><dd><bdi dir="ltr">{p.board ?? '—'}</bdi></dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('uptime')}</dt><dd>{p.uptimeSeconds === null ? '—' : <Uptime seconds={p.uptimeSeconds} />}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('cpu')}</dt><dd><bdi dir="ltr">{p.cpuLoad === null ? '—' : `${p.cpuLoad}%`}</bdi></dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('lastAccounting')}</dt><dd>{d.lastAccountingAt ? formatDateTime(d.lastAccountingAt, locale) : t('never')}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('openSessions')}</dt><dd>{d.openSessions}</dd></div>
          <div><dt className="text-zinc-600 dark:text-zinc-400">{t('failedCommands')}</dt><dd className={d.failedCommands > 0 ? 'font-semibold text-red-700 dark:text-red-400' : undefined}>{d.failedCommands}</dd></div>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onEdit}>{t('edit')}</Button>
          <Button variant="secondary" onClick={onScript}>{t('script')}</Button>
          <Button variant="secondary" onClick={onRotate}>{t('rotate')}</Button>
          <Button variant="danger" onClick={onDelete}>{t('delete')}</Button>
        </div>
      </Card>
    </li>
  );
}

function Devices() {
  const t = useTranslations('Admin.devices');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const q = useQuery({ queryKey: ['nas', tenantId], queryFn: () => listNas(tenantId), refetchInterval: 60_000 });
  const [form, setForm] = useState<NasDevice | 'new' | null>(null);
  const [script, setScript] = useState<NasDevice | null>(null);
  const [rotating, setRotating] = useState<NasDevice | null>(null);
  const [deleting, setDeleting] = useState<NasDevice | null>(null);
  const [secret, setSecret] = useState<{ secret: DeviceSecret; intro: string } | null>(null);
  const rotate = useMutation({
    mutationFn: (d: NasDevice) => rotateNasSecret(d.id),
    onSuccess: (r, d) => {
      setRotating(null);
      setSecret({ secret: r, intro: t('rotatedIntro', { name: d.shortname }) });
      void qc.invalidateQueries({ queryKey: ['nas'] });
    },
  });
  const remove = useMutation({
    mutationFn: (d: NasDevice) => deleteNas(d.id),
    onSuccess: () => {
      setDeleting(null);
      void qc.invalidateQueries({ queryKey: ['nas'] });
    },
  });
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={<Button onClick={() => setForm('new')}>{t('add')}</Button>} />
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} hint={t('emptyHint')} action={<Button onClick={() => setForm('new')}>{t('add')}</Button>} />}
      <ul className="flex flex-col gap-2">
        {q.data?.map((d) => (
          <Row key={d.id} d={d} onEdit={() => setForm(d)} onScript={() => setScript(d)} onRotate={() => setRotating(d)} onDelete={() => setDeleting(d)} />
        ))}
      </ul>
      {form && <DeviceForm device={form === 'new' ? null : form} onClose={() => setForm(null)} onCreated={(c) => { setForm(null); setSecret({ secret: c, intro: t('createdIntro', { name: c.shortname }) }); }} />}
      {script && <ProvisionModal device={script} onClose={() => setScript(null)} />}
      {rotating && (
        <Modal title={t('rotateTitle', { name: rotating.shortname })} onClose={() => setRotating(null)} closeLabel={tc('actions.close')}>
          <div className="flex flex-col gap-4">
            <p className="text-sm">{t('rotateBody')}</p>
            <InlineError error={rotate.error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRotating(null)}>{tc('actions.cancel')}</Button>
              <Button variant="danger" onClick={() => rotate.mutate(rotating)} disabled={rotate.isPending}>{t('rotate')}</Button>
            </div>
          </div>
        </Modal>
      )}
      {deleting && (
        <Modal title={t('deleteTitle', { name: deleting.shortname })} onClose={() => { setDeleting(null); remove.reset(); }} closeLabel={tc('actions.close')}>
          <div className="flex flex-col gap-4">
            <p className="text-sm">{t('deleteBody')}</p>
            <InlineError error={remove.error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => { setDeleting(null); remove.reset(); }}>{tc('actions.cancel')}</Button>
              <Button variant="danger" onClick={() => remove.mutate(deleting)} disabled={remove.isPending}>{t('delete')}</Button>
            </div>
          </div>
        </Modal>
      )}
      {secret && <SecretReveal secret={secret.secret} intro={secret.intro} onClose={() => setSecret(null)} />}
      <DeviceGroupsCard />
    </>
  );
}

export function DevicesScreen() {
  return (
    <NeedsTenant>
      <Devices />
    </NeedsTenant>
  );
}
