'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { createCardDesign, deleteCardDesign, fetchCardDesignPreview, listCardDesigns, updateCardDesign } from '@/lib/admin-api';
import { DESIGN_FIELDS, type BatchLayout, type CardDesign, type DesignConfig, type DesignField } from '@/lib/admin-types';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

const DEFAULTS: DesignConfig = {
  columns: 3, cardWidthMm: 62, cardHeightMm: 38, gapMm: 3, backgroundColor: '#ffffff', textColor: '#111111', accentColor: '#0b5ed7',
  title: '', footer: '', fields: ['planName', 'price', 'validity'], codeLabel: 'Code', currency: '', codeFontPt: 16, border: true, radiusMm: 2,
};
const LAYOUTS: BatchLayout[] = ['A4', 'T58', 'T80'];
const HEX = /^#[0-9a-fA-F]{6}$/;

function Preview({ design, onClose }: { design: CardDesign; onClose: () => void }) {
  const t = useTranslations('Admin.cardDesigns');
  const tc = useTranslations('Admin');
  const q = useQuery({ queryKey: ['card-design-preview', design.id, design.updatedAt], queryFn: () => fetchCardDesignPreview(design.id) });
  return (
    <Modal title={t('previewTitle', { name: design.name })} onClose={onClose} closeLabel={tc('actions.close')}>
      {q.isPending && <LoadingBlock rows={2} />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && <iframe title={t('previewTitle', { name: design.name })} sandbox="" srcDoc={q.data} className="h-96 w-full rounded-xl border border-zinc-200 bg-white dark:border-zinc-700" />}
    </Modal>
  );
}

function DesignForm({ design, onClose }: { design?: CardDesign; onClose: () => void }) {
  const t = useTranslations('Admin.cardDesigns');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const [name, setName] = useState(design?.name ?? '');
  const [layout, setLayout] = useState<BatchLayout>(design?.layout ?? 'A4');
  const [isDefault, setIsDefault] = useState(design?.isDefault ?? false);
  const [c, setC] = useState<DesignConfig>(design?.config ?? DEFAULTS);
  const num = (k: 'columns' | 'cardWidthMm' | 'cardHeightMm' | 'gapMm' | 'codeFontPt' | 'radiusMm', min: number, max: number, int = false) => ({
    value: String(c[k]),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setC({ ...c, [k]: Number(e.target.value) }),
    error: !(c[k] >= min && c[k] <= max && (!int || Number.isInteger(c[k]))) ? t('range', { min, max }) : null,
  });
  const cols = num('columns', 1, 6, true), w = num('cardWidthMm', 30, 200), h = num('cardHeightMm', 20, 120), gap = num('gapMm', 0, 20), font = num('codeFontPt', 8, 40), radius = num('radiusMm', 0, 10);
  const colorsOk = HEX.test(c.backgroundColor) && HEX.test(c.textColor) && HEX.test(c.accentColor);
  const logoOk = !c.logoUrl || /^https:\/\/\S+$/.test(c.logoUrl);
  const valid = !!name.trim() && !cols.error && !w.error && !h.error && !gap.error && !font.error && !radius.error && colorsOk && logoOk;
  const toggleField = (f: DesignField) => setC({ ...c, fields: DESIGN_FIELDS.filter((x) => (x === f ? !c.fields.includes(f) : c.fields.includes(x))) });
  const save = useMutation({
    mutationFn: () => {
      const config: DesignConfig = { ...c, logoUrl: c.logoUrl?.trim() || undefined };
      return design ? updateCardDesign(design.id, { name: name.trim(), layout, config, isDefault }) : createCardDesign({ tenantId, name: name.trim(), layout, config, isDefault });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['card-designs'] });
      onClose();
    },
  });
  const colorField = (k: 'backgroundColor' | 'textColor' | 'accentColor', label: string) => (
    <TextField label={label} ltr value={c[k]} maxLength={7} onChange={(e) => setC({ ...c, [k]: e.target.value })} error={!HEX.test(c[k]) ? t('colorHint') : null} />
  );
  return (
    <Modal title={design ? t('edit') : t('create')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
        <TextField label={t('name')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <SelectField label={t('layout')} value={layout} onChange={(e) => setLayout(e.target.value as BatchLayout)}>
          {LAYOUTS.map((l) => <option key={l} value={l}>{t(`layouts.${l}`)}</option>)}
        </SelectField>
        <div className="grid grid-cols-2 gap-3">
          {layout === 'A4' && <TextField label={t('columns')} inputMode="numeric" ltr {...cols} />}
          <TextField label={t('cardWidth')} inputMode="decimal" ltr {...w} />
          <TextField label={t('cardHeight')} inputMode="decimal" ltr {...h} />
          <TextField label={t('gap')} inputMode="decimal" ltr {...gap} />
          <TextField label={t('codeFont')} inputMode="decimal" ltr {...font} />
          <TextField label={t('radius')} inputMode="decimal" ltr {...radius} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          {colorField('backgroundColor', t('background'))}
          {colorField('textColor', t('text'))}
          {colorField('accentColor', t('accent'))}
        </div>
        <TextField label={t('cardTitle')} hint={t('titleHint')} value={c.title} maxLength={60} onChange={(e) => setC({ ...c, title: e.target.value })} />
        <TextField label={t('footer')} value={c.footer} maxLength={120} onChange={(e) => setC({ ...c, footer: e.target.value })} />
        <TextField label={t('logo')} hint={t('logoHint')} ltr value={c.logoUrl ?? ''} maxLength={300} onChange={(e) => setC({ ...c, logoUrl: e.target.value })} error={!logoOk ? t('logoHint') : null} />
        <TextField label={t('codeLabel')} value={c.codeLabel} maxLength={20} onChange={(e) => setC({ ...c, codeLabel: e.target.value })} />
        <TextField label={t('currency')} ltr value={c.currency} maxLength={8} onChange={(e) => setC({ ...c, currency: e.target.value })} />
        <fieldset className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <legend className="px-1 text-sm font-medium">{t('fields')}</legend>
          {DESIGN_FIELDS.map((f) => (
            <label key={f} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5" checked={c.fields.includes(f)} onChange={() => toggleField(f)} />
              {t(`field.${f}`)}
            </label>
          ))}
        </fieldset>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={c.border} onChange={(e) => setC({ ...c, border: e.target.checked })} />{t('border')}</label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />{t('makeDefault')}</label>
        <InlineError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button type="submit" disabled={!valid || save.isPending}>{tc('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Row({ d, onEdit, onPreview }: { d: CardDesign; onEdit: () => void; onPreview: () => void }) {
  const t = useTranslations('Admin.cardDesigns');
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['card-designs'] });
  const makeDefault = useMutation({ mutationFn: () => updateCardDesign(d.id, { isDefault: true }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: () => deleteCardDesign(d.id), onSuccess: refresh });
  return (
    <li>
      <Card className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><p className="font-semibold">{d.name}</p>{d.isDefault && <Badge tone="good">{t('default')}</Badge>}</div>
          <Badge>{t(`layouts.${d.layout}`)}</Badge>
        </div>
        <div className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
          {[d.config.backgroundColor, d.config.textColor, d.config.accentColor].map((col, i) => <span key={i} aria-hidden className="h-5 w-5 rounded border border-zinc-300" style={{ background: col }} />)}
          <span>{d.config.cardWidthMm} × {d.config.cardHeightMm} mm</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onPreview}>{t('preview')}</Button>
          <Button variant="secondary" onClick={onEdit}>{t('editShort')}</Button>
          {!d.isDefault && <Button variant="secondary" onClick={() => makeDefault.mutate()} disabled={makeDefault.isPending}>{t('makeDefault')}</Button>}
          {!confirming && <Button variant="secondary" onClick={() => setConfirming(true)}>{t('delete')}</Button>}
        </div>
        {confirming && (
          <div role="alert" className="flex flex-col gap-2 rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950">
            <p>{t('deleteConfirm', { name: d.name })}</p>
            <div className="flex gap-2">
              <Button variant="danger" onClick={() => remove.mutate()} disabled={remove.isPending}>{t('confirmDelete')}</Button>
              <Button variant="secondary" onClick={() => setConfirming(false)}>{t('keep')}</Button>
            </div>
          </div>
        )}
        <InlineError error={makeDefault.error ?? remove.error} />
      </Card>
    </li>
  );
}

function CardDesigns() {
  const t = useTranslations('Admin.cardDesigns');
  const { tenantId } = useScope();
  const [form, setForm] = useState<CardDesign | 'new' | null>(null);
  const [preview, setPreview] = useState<CardDesign | null>(null);
  const q = useQuery({ queryKey: ['card-designs', tenantId], queryFn: () => listCardDesigns(tenantId) });
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={<Button onClick={() => setForm('new')}>{t('create')}</Button>} />
      {q.isPending && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('empty')} hint={t('emptyHint')} action={<Button onClick={() => setForm('new')}>{t('create')}</Button>} />}
      <ul className="flex flex-col gap-2">{q.data?.map((d) => <Row key={d.id} d={d} onEdit={() => setForm(d)} onPreview={() => setPreview(d)} />)}</ul>
      {form && <DesignForm design={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
      {preview && <Preview design={preview} onClose={() => setPreview(null)} />}
    </>
  );
}

export function CardDesignsScreen() {
  return (
    <NeedsTenant>
      <CardDesigns />
    </NeedsTenant>
  );
}
