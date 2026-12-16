'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { createCardDesign, deleteCardDesign, fetchCardDesignPreview, listCardDesigns, listPlans, updateCardDesign } from '@/lib/admin-api';
import { DESIGN_FIELDS, type BatchLayout, type CardDesign, type DesignConfig, type DesignField } from '@/lib/admin-types';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { DesignPlacer } from './design-placer';
import { NeedsTenant } from './shell';

const PRESETS = {
  small: { columns: 4, cardWidthMm: 40, cardHeightMm: 25, gapMm: 3, codeFontPt: 9, showQr: false, title: '', footer: '' },
  medium: { columns: 3, cardWidthMm: 55, cardHeightMm: 32, gapMm: 3, codeFontPt: 11, showQr: true },
  large: { columns: 3, cardWidthMm: 62, cardHeightMm: 38, gapMm: 3, codeFontPt: 14, showQr: true },
} as const;

const DEFAULTS: DesignConfig = {
  columns: 3, cardWidthMm: 62, cardHeightMm: 38, gapMm: 3, backgroundColor: '#ffffff', textColor: '#111111', accentColor: '#0b5ed7',
  title: '', footer: '', fields: ['planName', 'price', 'validity'], codeLabel: 'Code', currency: '', codeFontPt: 16, border: true, radiusMm: 2, showQr: false, positions: {}, forPlanId: null,
};
const LAYOUTS: BatchLayout[] = ['A4', 'T58', 'T80'];
const HEX = /^#[0-9a-fA-F]{6}$/;

/** The picture as a JPEG no wider than 1200 px, small enough (under about 450 KB) for the server to keep with the design. */
async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const q of [0.85, 0.7, 0.55, 0.4]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= 590_000) return url;
  }
  throw new Error('too large');
}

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
  const [c, setC] = useState<DesignConfig>({ ...DEFAULTS, ...design?.config });
  const plans = useQuery({ queryKey: ['plans', tenantId], queryFn: () => listPlans(tenantId) });
  const num = (k: 'columns' | 'cardWidthMm' | 'cardHeightMm' | 'gapMm' | 'codeFontPt' | 'radiusMm', min: number, max: number, int = false) => ({
    value: String(c[k]),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setC({ ...c, [k]: Number(e.target.value) }),
    error: !(c[k] >= min && c[k] <= max && (!int || Number.isInteger(c[k]))) ? t('range', { min, max }) : null,
  });
  const cols = num('columns', 1, 12, true), w = num('cardWidthMm', 18, 200), h = num('cardHeightMm', 10, 120), gap = num('gapMm', 0, 20), font = num('codeFontPt', 8, 40), radius = num('radiusMm', 0, 10);
  const colorsOk = HEX.test(c.backgroundColor) && HEX.test(c.textColor) && HEX.test(c.accentColor);
  const logoOk = !c.logoUrl || /^https:\/\/\S+$/.test(c.logoUrl);
  const valid = !!name.trim() && !cols.error && !w.error && !h.error && !gap.error && !font.error && !radius.error && colorsOk && logoOk;
  const [imageError, setImageError] = useState<string | null>(null);
  const pickImage = async (file: File | undefined) => {
    setImageError(null);
    if (!file) return;
    try {
      setC((cur) => ({ ...cur }));
      const data = await shrinkImage(file);
      setC((cur) => ({ ...cur, backgroundImage: data }));
    } catch {
      setImageError(t('imageFailed'));
    }
  };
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
        {layout === 'A4' && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('presets.label')}>
            <span className="text-sm font-medium">{t('presets.label')}</span>
            {(['small', 'medium', 'large'] as const).map((k) => (
              <button key={k} type="button" className="min-h-11 rounded-md border border-zinc-400 px-3 text-sm" onClick={() => setC((cur) => ({ ...cur, ...PRESETS[k] }))}>
                {t(`presets.${k}`)}
              </button>
            ))}
          </div>
        )}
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
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium" htmlFor="design-bg">{t('backgroundPicture')}</label>
          <input id="design-bg" type="file" accept="image/png,image/jpeg,image/webp" className="text-sm" onChange={(e) => void pickImage(e.target.files?.[0])} />
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('imageHint')}</p>
          {c.backgroundImage && (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.backgroundImage} alt="" className="h-16 rounded border border-zinc-300" />
              <Button variant="secondary" onClick={() => setC({ ...c, backgroundImage: undefined })}>{t('removeImage')}</Button>
            </div>
          )}
          {imageError && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{imageError}</p>}
        </div>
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
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={c.showQr} onChange={(e) => setC({ ...c, showQr: e.target.checked })} />{t('showQr')}</label>
        {c.showQr && <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('qrHint')}</p>}
        {layout === 'A4' && <DesignPlacer c={c} onChange={(positions) => setC({ ...c, positions })} />}
        {plans.data && plans.data.length > 0 && (
          <SelectField label={t('forPlan')} hint={t('forPlanHint')} value={c.forPlanId ?? ''} onChange={(e) => setC({ ...c, forPlanId: e.target.value || null })}>
            <option value="">{t('forAnyPlan')}</option>
            {plans.data.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </SelectField>
        )}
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

/** A small picture of one card of this design: its colours, picture, title and a sample code. */
function Thumb({ c, title }: { c: DesignConfig; title: string }) {
  return (
    <div
      role="img"
      aria-label={title}
      className="relative flex w-full flex-col items-center justify-center overflow-hidden text-center"
      style={{
        aspectRatio: `${c.cardWidthMm} / ${c.cardHeightMm}`,
        maxHeight: 160,
        backgroundColor: c.backgroundColor,
        backgroundImage: c.backgroundImage ? `url("${c.backgroundImage}")` : undefined,
        backgroundSize: '100% 100%',
        color: c.textColor,
        border: c.border ? `1px solid ${c.accentColor}` : '1px solid transparent',
        borderRadius: `${Math.min(c.radiusMm * 2, 16)}px`,
      }}
    >
      {c.title && <span className="text-[11px] font-bold" style={{ color: c.accentColor }}>{c.title}</span>}
      <span dir="ltr" className="font-mono text-sm font-bold tracking-wide">4829165037</span>
      {c.showQr && <span aria-hidden className="absolute bottom-1 end-1 h-6 w-6 rounded-sm border border-zinc-400 bg-white text-[8px] leading-6 text-black">QR</span>}
    </div>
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
        <Thumb c={d.config} title={d.name} />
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
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{q.data?.map((d) => <Row key={d.id} d={d} onEdit={() => setForm(d)} onPreview={() => setPreview(d)} />)}</ul>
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
