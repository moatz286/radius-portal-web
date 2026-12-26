'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { SendCard } from './send-card';
import { createBatch, fetchBatchPdf, fetchBatchPrintPage, listCardDesigns, deleteVouchers, importCards, disableVoucher, enableVoucher, reissueVoucher, exportVouchers, getVoucherSummary, listPlans, listResellers, listVouchers, type VoucherFilter } from '@/lib/admin-api';
import { VOUCHER_STATUSES, type VoucherDate, type VoucherView, type BatchLayout, type CreatedBatch, type Plan, type Voucher, type VoucherStatus } from '@/lib/admin-types';
import { downloadBlob, downloadText, toCsv } from '@/lib/csv';
import { addDays, formatDateTime, khartoumDay } from '@/lib/khartoum';
import { describeBytes, formatMoney, formatSeconds } from '@/lib/format';
import { cleanCodeInput, parseInteger } from '@/lib/input';
import { loadPrintPrefs } from '@/lib/printing/rawbt';
import { VoucherSheet, printHtmlPage, printVouchers } from '@/components/print/voucher-sheet';
import { toWesternDigits } from '@/lib/trx';
import { Modal } from '@/components/ui/modal';
import { LoadMore } from '@/components/ui/load-more';
import { EmptyState, ErrorState, InlineError, LoadingBlock, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField, TextField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';
import { VoucherGroups } from './voucher-groups';

const TONE: Record<VoucherStatus, 'good' | 'warn' | 'bad' | 'neutral'> = { UNUSED: 'neutral', ACTIVE: 'good', EXPIRED: 'warn', DEPLETED: 'warn', DISABLED: 'bad', REFUNDED: 'bad' };

function usePlans() {
  const { tenantId, ready } = useScope();
  return useQuery({ queryKey: ['plans', tenantId], queryFn: () => listPlans(tenantId), enabled: ready });
}

function BatchModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Admin.vouchers');
  const tc = useTranslations('Admin');
  const { tenantId } = useScope();
  const qc = useQueryClient();
  const plans = usePlans();
  const resellers = useQuery({ queryKey: ['resellers', tenantId], queryFn: () => listResellers(tenantId) });
  const [planId, setPlanId] = useState('');
  const [quantity, setQuantity] = useState('50');
  const [layout, setLayout] = useState<BatchLayout>('A4');
  const [prefix, setPrefix] = useState('');
  const [length, setLength] = useState('10');
  const [columns, setColumns] = useState('3');
  const [designId, setDesignId] = useState('');
  const designs = useQuery({ queryKey: ['card-designs', tenantId], queryFn: () => listCardDesigns(tenantId) });
  const pdf = useMutation({ mutationFn: async (batchId: string) => downloadBlob(`cards-${khartoumDay()}.pdf`, await fetchBatchPdf(batchId, designId || undefined)) });
  const printWithDesign = useMutation({ mutationFn: async (batchId: string) => printHtmlPage(await fetchBatchPrintPage(batchId, designId || undefined)) });
  const [resellerId, setResellerId] = useState('');
  const [result, setResult] = useState<{ batch: CreatedBatch; plan: Plan | undefined } | null>(null);
  const active = plans.data?.filter((p) => p.isActive) ?? [];
  const qty = parseInteger(quantity);
  const len = parseInteger(length);
  const valid = !!planId && qty >= 1 && qty <= 2000 && len >= 6 && len <= 20 && /^\d{0,6}$/.test(prefix);
  const make = useMutation({
    mutationFn: () => createBatch({ tenantId, planId, quantity: qty, layout, length: len, prefix, resellerId: resellerId || undefined }),
    onSuccess: (batch) => {
      setResult({ batch, plan: plans.data?.find((p) => p.id === planId) });
      void qc.invalidateQueries({ queryKey: ['vouchers'] });
      void qc.invalidateQueries({ queryKey: ['summary'] });
    },
  });

  if (result) {
    const { batch, plan } = result;
    const info = { codes: batch.codes, layout: batch.layout, planCode: plan?.code ?? '', planName: plan?.name ?? '', price: plan?.price ?? '0', columns: Math.min(12, Math.max(1, parseInteger(columns) || 3)) };
    return (
      <Modal title={t('createdTitle')} onClose={onClose} closeLabel={tc('actions.close')}>
        <div className="flex flex-col gap-3">
          <p>{t('created', { count: batch.codes.length })}</p>
          <ul dir="ltr" className="max-h-48 overflow-y-auto rounded-xl bg-zinc-100 p-3 text-start font-mono text-sm dark:bg-zinc-800">
            {batch.codes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => printVouchers(info, loadPrintPrefs().mode)}>{t('print')}</Button>
            <Button variant="secondary" onClick={() => pdf.mutate(batch.id)} disabled={pdf.isPending}>{pdf.isPending ? t('pdfMaking') : t('pdf')}</Button>
            {designs.data && designs.data.length > 0 && (
              <Button variant="secondary" onClick={() => printWithDesign.mutate(batch.id)} disabled={printWithDesign.isPending}>{t('printDesign')}</Button>
            )}
            <Button variant="secondary" onClick={() => downloadText(`vouchers-${khartoumDay()}.csv`, toCsv([['code'], ...batch.codes.map((c) => [c])]))}>
              {t('download')}
            </Button>
          </div>
          {designs.data && designs.data.length > 0 && (
            <SelectField label={t('design')} hint={t('designHint')} value={designId} onChange={(e) => setDesignId(e.target.value)}>
              <option value="">{t('designDefault')}</option>
              {designs.data.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </SelectField>
          )}
          <InlineError error={printWithDesign.error ?? pdf.error} />
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('pdfHint')}</p>
          {batch.layout === 'A4' && <TextField label={t('columns')} hint={t('columnsHint')} inputMode="numeric" ltr value={columns} onChange={(e) => setColumns(e.target.value)} />}
          <VoucherSheet info={info} />
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={t('generate')} onClose={onClose} closeLabel={tc('actions.close')}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) make.mutate();
        }}
      >
        <SelectField label={t('plan')} value={planId} onChange={(e) => setPlanId(e.target.value)} required>
          <option value="">{plans.isPending ? tc('state.loading') : t('choosePlan')}</option>
          {active.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.code})
            </option>
          ))}
        </SelectField>
        {plans.data && active.length === 0 && <p className="text-sm text-amber-800 dark:text-amber-300">{t('noActivePlans')}</p>}
        <TextField label={t('quantity')} hint={t('quantityHint')} inputMode="numeric" ltr value={quantity} onChange={(e) => setQuantity(e.target.value)} error={quantity && !(qty >= 1 && qty <= 2000) ? t('quantityHint') : null} />
        <SelectField label={t('layout')} value={layout} onChange={(e) => setLayout(e.target.value as BatchLayout)}>
          <option value="A4">{t('layouts.A4')}</option>
          <option value="T80">{t('layouts.T80')}</option>
          <option value="T58">{t('layouts.T58')}</option>
        </SelectField>
        <div className="grid grid-cols-2 gap-3">
          <TextField label={t('prefix')} hint={t('prefixHint')} ltr maxLength={6} value={prefix} onChange={(e) => setPrefix(toWesternDigits(e.target.value).replace(/\D/g, '').slice(0, 6))} inputMode="numeric" />
          <TextField label={t('length')} inputMode="numeric" ltr value={length} onChange={(e) => setLength(e.target.value)} error={length && !(len >= 6 && len <= 20) ? t('lengthHint') : null} />
        </div>
        <SelectField label={t('reseller')} hint={t('resellerHint')} value={resellerId} onChange={(e) => setResellerId(e.target.value)}>
          <option value="">{t('noReseller')}</option>
          {resellers.data?.filter((r) => r.isActive).map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </SelectField>
        <InlineError error={make.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" disabled={!valid || make.isPending}>
            {make.isPending ? t('generating') : t('generate')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ReissueModal({ code, onClose }: { code: string; onClose: () => void }) {
  const t = useTranslations('Admin.vouchers.reissue');
  const tc = useTranslations('Admin');
  const run = useMutation({ mutationFn: () => reissueVoucher(code) });
  return (
    <Modal title={t('title')} onClose={onClose} closeLabel={tc('actions.close')}>
      <div className="flex flex-col gap-4">
        {run.data ? (
          <div role="status" className="flex flex-col gap-2">
            <p className="text-sm">{t('done', { code })}</p>
            <p dir="ltr" className="rounded-xl bg-zinc-100 p-3 text-center font-mono text-xl font-semibold dark:bg-zinc-800">{run.data.code}</p>
          </div>
        ) : (
          <p className="text-sm">{t('body', { code })}</p>
        )}
        <InlineError error={run.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.close')}</Button>
          {!run.data && <Button onClick={() => run.mutate()} disabled={run.isPending}>{t('confirm')}</Button>}
        </div>
      </div>
    </Modal>
  );
}

function VoucherRow({ v, onChanged }: { v: Voucher; onChanged: () => void }) {
  const t = useTranslations('Admin.vouchers');
  const tc = useTranslations('Admin');
  const ts = useTranslations('Admin.voucherStatus');
  const u = useTranslations('Admin.units');
  const bytes = (n: number) => { const b = describeBytes(n); return u(b.unit, { value: b.value }); };
  const locale = useLocale();
  const [confirm, setConfirm] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const revoke = useMutation({ mutationFn: () => disableVoucher(v.code), onSuccess: () => { setConfirm(false); onChanged(); } });
  const restore = useMutation({ mutationFn: () => enableVoucher(v.code), onSuccess: onChanged });
  const canRevoke = !v.deletedAt && (v.status === 'UNUSED' || v.status === 'ACTIVE');
  const canReissue = !v.deletedAt && !!v.soldAt && !v.activatedAt && (v.status === 'UNUSED' || v.status === 'DISABLED');
  return (
    <li className="rounded-2xl border border-zinc-200 shadow-soft bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span dir="ltr" className="font-mono text-lg font-semibold tracking-wider">{v.code}</span>
        <Badge tone={TONE[v.status]}>{ts(v.status)}</Badge>
      </div>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        <bdi dir="ltr">{v.planCode}</bdi> {v.planName} · {t('created_at')} {formatDateTime(v.createdAt, locale)}
        {v.expiresAt && ` · ${t('expires')} ${formatDateTime(v.expiresAt, locale)}`}
      </p>
      {v.activatedAt && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('firstUsed')} {formatDateTime(v.activatedAt, locale)}</p>
      )}
      {!!v.traffic?.sessions && (
        <p className="text-sm">
          {t('traffic.used')} <bdi>{bytes(v.traffic.inputOctets + v.traffic.outputOctets)}</bdi> · {t('traffic.online')} <bdi dir="ltr">{formatSeconds(v.traffic.seconds)}</bdi>
          {v.traffic.leftOctets !== null && <> · {t('traffic.left')} <bdi>{bytes(v.traffic.leftOctets)}</bdi></>}
        </p>
      )}
      {v.resellerName && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {t('rowReseller')}: {v.resellerName}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {canRevoke && <SendCard codes={[v.code]} />}
        {canRevoke && (
          <Button variant="danger" onClick={() => setConfirm(true)}>
            {t('revoke')}
          </Button>
        )}
        {canReissue && <Button variant="secondary" onClick={() => setReplacing(true)}>{t('reissue.button')}</Button>}
        {!v.deletedAt && v.status === 'DISABLED' && (
          <Button variant="secondary" onClick={() => restore.mutate()} disabled={restore.isPending}>
            {t('restore')}
          </Button>
        )}
      </div>
      <InlineError error={restore.error} />
      {replacing && <ReissueModal code={v.code} onClose={() => { setReplacing(false); onChanged(); }} />}
      {confirm && (
        <Modal title={t('revokeTitle')} onClose={() => setConfirm(false)} closeLabel={tc('actions.close')}>
          <div className="flex flex-col gap-4">
            <p className="text-sm">{t('revokeBody', { code: v.code })}</p>
            <InlineError error={revoke.error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirm(false)}>
                {tc('actions.cancel')}
              </Button>
              <Button variant="danger" onClick={() => revoke.mutate()} disabled={revoke.isPending}>
                {t('revoke')}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </li>
  );
}

/** The codes in a pasted list or a file: separated by spaces, commas, semicolons or lines. A header such as "code" is skipped by the server as invalid, so it is shown, not hidden. */
export function splitCodes(text: string): string[] {
  return text.split(/[\s,;]+/).map((c) => c.trim()).filter(Boolean);
}

function ImportModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Admin.vouchers.import');
  const tc = useTranslations('Admin');
  const { tenantId } = useScope();
  const qc = useQueryClient();
  const plans = usePlans();
  const resellers = useQuery({ queryKey: ['resellers', tenantId], queryFn: () => listResellers(tenantId) });
  const [planId, setPlanId] = useState('');
  const [resellerId, setResellerId] = useState('');
  const [text, setText] = useState('');
  const codes = splitCodes(toWesternDigits(text));
  const valid = !!planId && codes.length >= 1 && codes.length <= 2000;
  const run = useMutation({
    mutationFn: () => importCards({ tenantId, planId, codes, resellerId: resellerId || undefined }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['vouchers'] });
      void qc.invalidateQueries({ queryKey: ['summary'] });
    },
  });
  const onFile = async (f: File | undefined) => {
    if (f) setText(await f.text());
  };
  return (
    <Modal title={t('title')} onClose={onClose} closeLabel={tc('actions.close')}>
      <div className="flex flex-col gap-3">
        <p className="text-sm">{t('body')}</p>
        <SelectField label={t('plan')} value={planId} onChange={(e) => setPlanId(e.target.value)}>
          <option value="">{t('choose')}</option>
          {plans.data?.filter((p) => p.isActive).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </SelectField>
        <SelectField label={t('reseller')} value={resellerId} onChange={(e) => setResellerId(e.target.value)}>
          <option value="">{t('noReseller')}</option>
          {resellers.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </SelectField>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t('codes')}
          <textarea dir="ltr" rows={6} value={text} onChange={(e) => setText(e.target.value)} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 font-mono text-base font-normal dark:border-zinc-700 dark:bg-zinc-900" />
        </label>
        <input type="file" accept=".csv,.txt,text/plain,text/csv" aria-label={t('file')} onChange={(e) => void onFile(e.target.files?.[0])} />
        <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('count', { count: codes.length })}</p>
        <InlineError error={run.error} />
        {run.data && (
          <div role="status" className="text-sm">
            <p className="font-medium text-emerald-800 dark:text-emerald-300">{t('done', { count: run.data.imported })}</p>
            {run.data.skipped.length > 0 && (
              <>
                <p className="mt-1">{t('skipped', { count: run.data.skipped.length })}</p>
                <ul dir="ltr" className="max-h-32 overflow-y-auto text-xs">{run.data.skipped.map((s, i) => <li key={`${s.code}-${i}`}>{s.code} — {t(`reason.${s.reason}`)}</li>)}</ul>
              </>
            )}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.close')}</Button>
          <Button disabled={!valid || run.isPending} onClick={() => run.mutate()}>{t('go')}</Button>
        </div>
      </div>
    </Modal>
  );
}

function CleanModal({ tenantId, lettered = false, onClose }: { tenantId?: string; lettered?: boolean; onClose: () => void }) {
  const t = useTranslations('Admin.vouchers.clean');
  const tc = useTranslations('Admin');
  const qc = useQueryClient();
  const [days, setDays] = useState('30');
  const n = Number(toWesternDigits(days));
  const valid = Number.isInteger(n) && n >= 0 && n <= 3650;
  const run = useMutation({
    mutationFn: () => deleteVouchers(lettered ? { tenantId, lettered: true } : { tenantId, expired: true, olderThanDays: n }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['vouchers'] }),
  });
  return (
    <Modal title={lettered ? t('lettersTitle') : t('title')} onClose={onClose} closeLabel={tc('actions.close')}>
      <div className="flex flex-col gap-3">
        <p className="text-sm">{lettered ? t('lettersBody') : t('body')}</p>
        {!lettered && <TextField label={t('olderThan')} inputMode="numeric" ltr value={days} onChange={(e) => setDays(e.target.value)} />}
        <InlineError error={run.error} />
        {run.data && (
          <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">
            {t('done', { count: run.data.deleted })} {run.data.more ? t('more') : ''}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.close')}</Button>
          <Button variant="danger" disabled={(!lettered && !valid) || run.isPending} onClick={() => run.mutate()}>{t('confirm')}</Button>
        </div>
      </div>
    </Modal>
  );
}

function Vouchers() {
  const t = useTranslations('Admin.vouchers');
  const ts = useTranslations('Admin.voucherStatus');
  const locale = useLocale();
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const plans = usePlans();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<VoucherStatus | ''>('');
  const [view, setView] = useState<VoucherView | ''>('');
  const [groups, setGroups] = useState(false);
  const [batchId, setBatchId] = useState('');
  const [cleaning, setCleaning] = useState(false);
  const [cleaningLetters, setCleaningLetters] = useState(false);
  const [importing, setImporting] = useState(false);
  const [planId, setPlanId] = useState('');
  const [dateBy, setDateBy] = useState<VoucherDate>('used');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [creating, setCreating] = useState(false);
  const [exported, setExported] = useState<string | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(id);
  }, [search]);

  const today = khartoumDay();
  const dated = !!(from || to);
  const rangeOk = !from || !to || from <= to;
  const filter: VoucherFilter = { tenantId, view: view || undefined, status: status || undefined, planId: planId || undefined, batchId: batchId || undefined, q: debounced || undefined, ...(dated ? { dateBy, from: from || undefined, to: to || undefined } : {}) };
  const filtered = !!(debounced || status || planId || dated || view);
  const summary = useQuery({ queryKey: ['vouchers', 'summary', { ...filter, view: undefined, status: undefined }], queryFn: () => getVoucherSummary(filter), enabled: rangeOk && !groups });
  const q = useInfiniteQuery({
    queryKey: ['vouchers', filter],
    queryFn: ({ pageParam }) => listVouchers(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
    enabled: rangeOk,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  // The server builds the file (UTF-8 with a byte order mark, Khartoum dates). It allows 10 exports a minute per user.
  const exp = useMutation({
    mutationFn: () => exportVouchers(filter),
    onSuccess: ({ blob, filename }) => {
      downloadBlob(filename, blob);
      setExported(filename);
    },
  });

  return (
    <>
      <PageHeader
        title={t('title')}
        actions={
          <>
            <Button variant="secondary" onClick={() => exp.mutate()} disabled={exp.isPending || !rangeOk}>
              {exp.isPending ? t('exporting') : t('export')}
            </Button>
            <Button variant="secondary" onClick={() => setImporting(true)}>{t('import.button')}</Button>
            <Button onClick={() => setCreating(true)}>{t('generate')}</Button>
          </>
        }
      />
      {exported !== null && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{t('exported', { file: exported })}</p>}
      <InlineError error={exp.error} />
      <div role="tablist" aria-label={t('view.label')} className="flex flex-wrap gap-2">
        <Button role="tab" aria-selected={groups} variant={groups ? 'primary' : 'secondary'} onClick={() => setGroups(true)}>{t('groups.tab')}</Button>
        {(['', 'used', 'sold', 'expired', 'deleted'] as const).map((v) => (
          <Button key={v || 'all'} role="tab" aria-selected={!groups && view === v} variant={!groups && view === v ? 'primary' : 'secondary'} onClick={() => { setGroups(false); setBatchId(''); setView(v); }}>{t(`view.${v || 'all'}`)}</Button>
        ))}
        {view === 'expired' && <Button variant="danger" onClick={() => setCleaning(true)}>{t('clean.button')}</Button>}
        <Button variant="secondary" onClick={() => setCleaningLetters(true)}>{t('clean.lettersButton')}</Button>
      </div>
      {groups && <VoucherGroups onShowCards={(id) => { setBatchId(id); setGroups(false); setView(''); }} />}
      {!groups && batchId && (
        <p className="flex items-center gap-2 text-sm">
          {t('groups.filtered')} <Button variant="secondary" onClick={() => setBatchId('')}>{t('groups.clearFilter')}</Button>
        </p>
      )}
      {!groups && <Card className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TextField label={t('search')} hint={t('searchHint')} ltr value={search} onChange={(e) => setSearch(cleanCodeInput(e.target.value).slice(0, 20))} />
        <SelectField label={t('status')} value={status} onChange={(e) => setStatus(e.target.value as VoucherStatus | '')}>
          <option value="">{t('all')}</option>
          {VOUCHER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ts(s)}
            </option>
          ))}
        </SelectField>
        <SelectField label={t('plan')} value={planId} onChange={(e) => setPlanId(e.target.value)}>
          <option value="">{t('all')}</option>
          {plans.data?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectField>
        <SelectField label={t('dates.by')} value={dateBy} onChange={(e) => setDateBy(e.target.value as VoucherDate)}>
          {(['used', 'sold', 'created'] as const).map((d) => <option key={d} value={d}>{t(`dates.${d}`)}</option>)}
        </SelectField>
        <TextField label={t('dates.from')} type="date" ltr max={to || today} value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField label={t('dates.to')} type="date" ltr min={from || undefined} max={today} value={to} onChange={(e) => setTo(e.target.value)} />
        <div className="flex flex-wrap gap-2 sm:col-span-3">
          <Button variant="secondary" onClick={() => { setFrom(today); setTo(today); }}>{t('dates.today')}</Button>
          <Button variant="secondary" onClick={() => { setFrom(addDays(today, -6)); setTo(today); }}>{t('dates.week')}</Button>
          <Button variant="secondary" onClick={() => { setFrom(`${today.slice(0, 7)}-01`); setTo(today); }}>{t('dates.month')}</Button>
          {dated && <Button variant="secondary" onClick={() => { setFrom(''); setTo(''); }}>{t('dates.clear')}</Button>}
        </div>
        {!rangeOk && <p role="alert" className="text-sm font-medium text-red-700 sm:col-span-3 dark:text-red-400">{t('dates.bad')}</p>}
      </Card>}
      {!groups && rangeOk && view !== 'deleted' && summary.data && (
        <dl aria-label={t('counts.label')} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(['total', 'used', 'notUsed', 'sold'] as const).map((k) => (
            <Card key={k}><dt className="text-sm text-zinc-600 dark:text-zinc-400">{t(`counts.${k}`)}</dt><dd className="mt-1 text-2xl font-semibold">{summary.data[k]}</dd></Card>
          ))}
        </dl>
      )}
      {!groups && rangeOk && view !== 'deleted' && summary.data?.earned && (
        <Card>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('earned.title')}</p>
          <p className="mt-1 text-2xl font-semibold">{formatMoney(summary.data.earned.total, locale)}</p>
          <dl className="mt-2 flex flex-col gap-1 text-sm">
            {(['recorded', 'unrecorded'] as const).map((k) => (
              <div key={k} className="flex flex-wrap justify-between gap-2"><dt>{t(`earned.${k}`, { count: summary.data.earned![k].cards })}</dt><dd className="font-semibold">{formatMoney(summary.data.earned![k].amount, locale)}</dd></div>
            ))}
          </dl>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{t('earned.hint')}</p>
        </Card>
      )}
      {!groups && <InlineError error={summary.error} />}
      {!groups && <>
      {q.isPending && rangeOk && <LoadingBlock />}
      {q.error && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState title={filtered ? t('noMatches') : t('empty')} hint={filtered ? undefined : t('emptyHint')} action={!filtered ? <Button onClick={() => setCreating(true)}>{t('generate')}</Button> : undefined} />}
      <ul className="flex flex-col gap-2">
        {items.map((v) => (
          <VoucherRow key={v.id} v={v} onChanged={() => void qc.invalidateQueries({ queryKey: ['vouchers'] })} />
        ))}
      </ul>
      <LoadMore hasNext={!!q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
      </>}
      {importing && <ImportModal onClose={() => setImporting(false)} />}
      {cleaning && <CleanModal tenantId={tenantId} onClose={() => setCleaning(false)} />}
      {cleaningLetters && <CleanModal tenantId={tenantId} lettered onClose={() => setCleaningLetters(false)} />}
      {creating && <BatchModal onClose={() => setCreating(false)} />}
    </>
  );
}

export function VouchersScreen() {
  return (
    <NeedsTenant>
      <Vouchers />
    </NeedsTenant>
  );
}
