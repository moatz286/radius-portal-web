'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { createNasGroup, deleteNasGroup, listNasGroups, updateNasGroup } from '@/lib/admin-api';
import type { DeviceGroup } from '@/lib/admin-types';
import { ErrorState, InlineError, LoadingBlock } from '@/components/ui/states';
import { Button, Card, TextField } from '@/components/ui/ui';
import { useScope } from './auth';

function Row({ g }: { g: DeviceGroup }) {
  const t = useTranslations('Admin.deviceGroups');
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [name, setName] = useState(g.name);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['nas-groups'] });
    void qc.invalidateQueries({ queryKey: ['nas'] });
  };
  const rename = useMutation({ mutationFn: () => updateNasGroup(g.id, { name: name.trim() }), onSuccess: () => { setEditing(false); refresh(); } });
  const remove = useMutation({ mutationFn: () => deleteNasGroup(g.id), onSuccess: refresh });
  return (
    <li className="flex flex-col gap-2 border-t border-zinc-200 py-2 first:border-t-0 dark:border-zinc-800">
      {editing ? (
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) rename.mutate(); }}>
          <div className="flex-1"><TextField label={t('name')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></div>
          <Button type="submit" disabled={!name.trim() || rename.isPending}>{t('save')}</Button>
          <Button variant="secondary" onClick={() => { setEditing(false); setName(g.name); }}>{t('cancel')}</Button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p><span className="font-semibold">{g.name}</span> <span className="text-sm text-zinc-600 dark:text-zinc-400">· {t('devices', { count: g.devices })}</span></p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setEditing(true)}>{t('rename')}</Button>
            {!confirming && <Button variant="secondary" onClick={() => setConfirming(true)}>{t('delete')}</Button>}
          </div>
        </div>
      )}
      {confirming && (
        <div role="alert" className="flex flex-col gap-2 rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950">
          <p>{t('deleteConfirm', { name: g.name })}</p>
          <div className="flex gap-2">
            <Button variant="danger" onClick={() => remove.mutate()} disabled={remove.isPending}>{t('confirmDelete')}</Button>
            <Button variant="secondary" onClick={() => setConfirming(false)}>{t('keep')}</Button>
          </div>
        </div>
      )}
      <InlineError error={rename.error ?? remove.error} />
    </li>
  );
}

/** Router groups: a label for a set of routers (a tower, a district), picked when a router is added or edited. */
export function DeviceGroupsCard() {
  const t = useTranslations('Admin.deviceGroups');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [name, setName] = useState('');
  const q = useQuery({ queryKey: ['nas-groups', tenantId], queryFn: () => listNasGroups(tenantId) });
  const add = useMutation({
    mutationFn: () => createNasGroup({ tenantId, name: name.trim() }),
    onSuccess: () => { setName(''); void qc.invalidateQueries({ queryKey: ['nas-groups'] }); },
  });
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold">{t('title')}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('hint')}</p>
      </div>
      {q.isPending && <LoadingBlock rows={1} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('empty')}</p>}
      <ul>{q.data?.map((g) => <Row key={g.id} g={g} />)}</ul>
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add.mutate(); }}>
        <div className="flex-1"><TextField label={t('new')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></div>
        <Button type="submit" disabled={!name.trim() || add.isPending}>{t('add')}</Button>
      </form>
      <InlineError error={add.error} />
    </Card>
  );
}
