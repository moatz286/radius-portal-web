'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { createPlan, listPlans, updatePlan } from '@/lib/admin-api';
import type { Plan } from '@/lib/admin-types';
import { describeData, describeDuration, describeSpeed, formatMoney } from '@/lib/format';
import { emptyPlanForm, planFormToPayload, planToForm, type PlanFields, type PlanFormState } from '@/lib/plan-form';
import { cleanAmountInput } from '@/lib/input';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

function PlanForm({ plan, onClose }: { plan: Plan | null; onClose: () => void }) {
  const t = useTranslations('Admin.plans');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const editing = !!plan;
  const [f, setF] = useState<PlanFormState>(plan ? planToForm(plan) : emptyPlanForm());
  const [errors, setErrors] = useState<Partial<Record<PlanFields, true>>>({});
  const set = <K extends keyof PlanFormState>(k: K, v: PlanFormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const save = useMutation({
    mutationFn: async () => {
      const r = planFormToPayload(f, editing);
      if (!r.ok) {
        setErrors(r.errors);
        return null;
      }
      setErrors({});
      const { code, ...rest } = r.payload;
      return plan ? updatePlan(plan.id, rest) : createPlan({ ...rest, code, tenantId, uptimeSeconds: rest.uptimeSeconds, idleTimeout: null, interimInterval: 300, macBind: rest.macBind });
    },
    onSuccess: (r) => {
      if (!r) return;
      void qc.invalidateQueries({ queryKey: ['plans'] });
      onClose();
    },
  });
  const err = (k: PlanFields) => (errors[k] ? t('invalid') : null);
  return (
    <Modal title={editing ? t('edit') : t('create')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <TextField label={t('code')} hint={editing ? t('codeFixed') : t('codeHint')} ltr value={f.code} disabled={editing} onChange={(e) => set('code', e.target.value.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32))} error={err('code')} />
        <TextField label={t('name')} value={f.name} maxLength={120} onChange={(e) => set('name', e.target.value)} error={err('name')} />
        <TextField label={t('price')} hint="SDG" inputMode="decimal" ltr value={f.price} onChange={(e) => set('price', cleanAmountInput(e.target.value))} error={err('price')} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label={t('validity')} hint={t('validityHint')} inputMode="numeric" ltr value={f.validity} onChange={(e) => set('validity', e.target.value)} error={err('validity')} />
          <SelectField label={t('unit')} value={f.validityUnit} onChange={(e) => set('validityUnit', e.target.value as PlanFormState['validityUnit'])}>
            <option value="days">{t('units.days')}</option>
            <option value="hours">{t('units.hours')}</option>
            <option value="minutes">{t('units.minutes')}</option>
          </SelectField>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={f.dataLimited} onChange={(e) => set('dataLimited', e.target.checked)} className="h-5 w-5" />
          {t('limitData')}
        </label>
        {f.dataLimited && (
          <div className="grid grid-cols-2 gap-3">
            <TextField label={t('data')} inputMode="numeric" ltr value={f.data} onChange={(e) => set('data', e.target.value)} error={err('data')} />
            <SelectField label={t('unit')} value={f.dataUnit} onChange={(e) => set('dataUnit', e.target.value as PlanFormState['dataUnit'])}>
              <option value="gb">{t('units.gb')}</option>
              <option value="mb">{t('units.mb')}</option>
            </SelectField>
          </div>
        )}
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={f.uptimeLimited} onChange={(e) => set('uptimeLimited', e.target.checked)} className="h-5 w-5" />
          {t('limitTime')}
        </label>
        {f.uptimeLimited && (
          <div className="grid grid-cols-2 gap-3">
            <TextField label={t('uptime')} inputMode="numeric" ltr value={f.uptime} onChange={(e) => set('uptime', e.target.value)} error={err('uptime')} />
            <SelectField label={t('unit')} value={f.uptimeUnit} onChange={(e) => set('uptimeUnit', e.target.value as PlanFormState['uptimeUnit'])}>
              <option value="days">{t('units.days')}</option>
              <option value="hours">{t('units.hours')}</option>
              <option value="minutes">{t('units.minutes')}</option>
            </SelectField>
          </div>
        )}
        <div className="grid grid-cols-3 gap-3">
          <TextField label={t('down')} inputMode="numeric" ltr value={f.down} onChange={(e) => set('down', e.target.value)} error={err('down')} />
          <TextField label={t('up')} inputMode="numeric" ltr value={f.up} onChange={(e) => set('up', e.target.value)} error={err('up')} />
          <SelectField label={t('unit')} value={f.speedUnit} onChange={(e) => set('speedUnit', e.target.value as PlanFormState['speedUnit'])}>
            <option value="mbps">Mbps</option>
            <option value="kbps">Kbps</option>
          </SelectField>
        </div>
        <fieldset className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <legend className="px-1 text-sm font-semibold">{t('fairUse')}</legend>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={f.fairUse} onChange={(e) => set('fairUse', e.target.checked)} className="h-5 w-5" />
            {t('fairUseOn')}
          </label>
          {f.fairUse && (
            <>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('fairUseHint')}</p>
              <div className="grid grid-cols-2 gap-3">
                <TextField label={t('fairAfter')} inputMode="numeric" ltr value={f.fairAfter} onChange={(e) => set('fairAfter', e.target.value)} error={err('fairAfter')} />
                <SelectField label={t('unit')} value={f.fairAfterUnit} onChange={(e) => set('fairAfterUnit', e.target.value as PlanFormState['fairAfterUnit'])}>
                  <option value="gb">{t('units.gb')}</option>
                  <option value="mb">{t('units.mb')}</option>
                </SelectField>
                <TextField label={t('fairDown')} inputMode="numeric" ltr value={f.fairDown} onChange={(e) => set('fairDown', e.target.value)} error={err('fairDown')} />
                <TextField label={t('fairUp')} inputMode="numeric" ltr value={f.fairUp} onChange={(e) => set('fairUp', e.target.value)} error={err('fairUp')} />
              </div>
            </>
          )}
        </fieldset>
        <fieldset className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <legend className="px-1 text-sm font-semibold">{t('windows')}</legend>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('windowsHint')}</p>
          {f.windows.map((w, i) => (
            <div key={i} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-5" role="group" aria-label={t('windowN', { n: i + 1 })}>
              <TextField label={t('from')} type="time" ltr value={w.from} onChange={(e) => set('windows', f.windows.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)))} />
              <TextField label={t('to')} type="time" ltr value={w.to} onChange={(e) => set('windows', f.windows.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)))} />
              <TextField label={t('down')} inputMode="numeric" ltr value={w.down} onChange={(e) => set('windows', f.windows.map((x, j) => (j === i ? { ...x, down: e.target.value } : x)))} />
              <TextField label={t('up')} inputMode="numeric" ltr value={w.up} onChange={(e) => set('windows', f.windows.map((x, j) => (j === i ? { ...x, up: e.target.value } : x)))} />
              <Button variant="ghost" onClick={() => set('windows', f.windows.filter((_, j) => j !== i))}>{t('removeWindow')}</Button>
            </div>
          ))}
          {errors.windows && <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">{t('windowsInvalid')}</p>}
          {f.windows.length < 4 && (
            <Button variant="secondary" className="self-start" onClick={() => set('windows', [...f.windows, { from: '00:00', to: '06:00', down: f.down, up: f.up }])}>{t('addWindow')}</Button>
          )}
        </fieldset>
        <TextField label={t('devices')} inputMode="numeric" ltr value={f.simultaneousUse} onChange={(e) => set('simultaneousUse', e.target.value)} error={err('simultaneousUse')} />
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={f.macBind} onChange={(e) => set('macBind', e.target.checked)} className="h-5 w-5" />
          {t('macBind')}
        </label>
        {editing && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={f.isActive} onChange={(e) => set('isActive', e.target.checked)} className="h-5 w-5" />
            {t('active')}
          </label>
        )}
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function PlanSummary({ p }: { p: Plan }) {
  const t = useTranslations('Admin.plans');
  const u = useTranslations('Admin.units');
  const d = describeDuration(p.validitySeconds);
  const s = describeSpeed(p.downKbps);
  const data = p.dataMiB === null ? t('unlimitedData') : (() => { const x = describeData(p.dataMiB); return u(x.unit, { value: x.value }); })();
  return (
    <p className="text-sm text-zinc-600 dark:text-zinc-400">
      {u(d.unit, { count: d.count })} · {u(s.unit, { value: s.value })} · {data} · {t('devicesCount', { count: p.simultaneousUse })}
      {p.fairUse && <> · {t('fairUseShort')}</>}
      {!!p.speedWindows?.length && <> · {t('windowsShort', { count: p.speedWindows.length })}</>}
    </p>
  );
}

function Plans() {
  const t = useTranslations('Admin.plans');
  const locale = useLocale();
  const { tenantId } = useScope();
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  const q = useQuery({ queryKey: ['plans', tenantId], queryFn: () => listPlans(tenantId) });
  return (
    <>
      <PageHeader title={t('title')} actions={<Button onClick={() => setEditing('new')}>{t('create')}</Button>} />
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} hint={t('emptyHint')} action={<Button onClick={() => setEditing('new')}>{t('create')}</Button>} />}
      <ul className="flex flex-col gap-2">
        {q.data?.map((p) => (
          <li key={p.id}>
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold">
                  {p.name} <bdi dir="ltr" className="font-mono text-sm text-zinc-500">{p.code}</bdi>
                </p>
                <PlanSummary p={p} />
              </div>
              <div className="flex items-center gap-3">
                <span className="text-lg font-semibold">{formatMoney(p.price, locale)}</span>
                {!p.isActive && <Badge tone="warn">{t('inactive')}</Badge>}
                <Button variant="secondary" onClick={() => setEditing(p)}>{t('edit')}</Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {editing && <PlanForm plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

export function PlansScreen() {
  return (
    <NeedsTenant>
      <Plans />
    </NeedsTenant>
  );
}
