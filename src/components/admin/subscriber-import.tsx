'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { importSubscribers, listPlans } from '@/lib/admin-api';
import type { ImportReport } from '@/lib/admin-types';
import { downloadText, toCsv } from '@/lib/csv';
import { InlineError, PageHeader } from '@/components/ui/states';
import { Badge, Button, Card, SelectField } from '@/components/ui/ui';
import { useScope } from './auth';
import { NeedsTenant } from './shell';

/** What the server accepts in one go (docs/subscribers.md, Import). */
const MAX_CHARS = 900_000;

function Summary({ r, applied }: { r: ImportReport; applied: boolean }) {
  const t = useTranslations('Admin.import');
  const s = r.summary;
  return (
    <Card className="flex flex-col gap-3">
      <p className="font-semibold">{applied ? t('doneTitle') : t('checkedTitle')}</p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([['rows', s.rows], ['ok', s.ok], ['failed', s.failed], ['withBalance', s.withBalance]] as const).map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-zinc-600 dark:text-zinc-400">{t(`summary.${k}`)}</dt>
            <dd className="text-xl font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      {s.newGroups > 0 && <p className="text-sm">{t(applied ? 'groupsCreated' : 'groupsWould', { count: s.newGroups })}</p>}
      {r.ignoredColumns.length > 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('ignored', { columns: r.ignoredColumns.join(', ') })}</p>}
    </Card>
  );
}

function Problems({ r }: { r: ImportReport }) {
  const t = useTranslations('Admin.import');
  const bad = r.rows.filter((x) => !x.ok);
  if (bad.length === 0) return null;
  return (
    <Card className="flex flex-col gap-2">
      <p className="font-semibold">{t('problems', { count: bad.length })}</p>
      <ul className="flex flex-col gap-1 text-sm">
        {bad.slice(0, 200).map((x) => (
          <li key={x.row} className="flex flex-wrap items-center gap-2">
            <Badge tone="bad">{t('line', { row: x.row })}</Badge>
            <bdi dir="ltr" className="font-mono">{x.username || '—'}</bdi>
            <span>{t(`codes.${x.error?.code ?? 'UNKNOWN'}` as 'codes.UNKNOWN')}</span>
          </li>
        ))}
      </ul>
      {bad.length > 200 && <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('moreProblems', { count: bad.length - 200 })}</p>}
    </Card>
  );
}

function Import() {
  const t = useTranslations('Admin.import');
  const qc = useQueryClient();
  const { tenantId } = useScope();
  const plans = useQuery({ queryKey: ['plans', tenantId], queryFn: () => listPlans(tenantId) });
  const fileRef = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [planId, setPlanId] = useState('');
  const [createGroups, setCreateGroups] = useState(false);
  const [checked, setChecked] = useState<ImportReport | null>(null);
  const [applied, setApplied] = useState<ImportReport | null>(null);
  const tooBig = csv.length > MAX_CHARS;
  const run = useMutation({
    mutationFn: (dryRun: boolean) => importSubscribers({ csv, planId: planId || undefined, createGroups, dryRun, tenantId }),
    onSuccess: (r) => {
      if (r.dryRun) setChecked(r);
      else {
        setApplied(r);
        void qc.invalidateQueries({ queryKey: ['subscribers'] });
      }
    },
  });
  const reset = () => {
    setChecked(null);
    setApplied(null);
    run.reset();
  };
  async function pick(file: File | undefined) {
    if (!file) return;
    setCsv(await file.text());
    setFileName(file.name);
    reset();
  }
  const fileError = (checked ?? applied)?.fileError;
  const passwords = applied?.rows.filter((x) => x.ok && x.password) ?? [];
  const canApply = !!checked && !checked.fileError && checked.summary.ok > 0 && !applied;
  return (
    <>
      <Link href="/subscribers" className="self-start text-sm text-emerald-800 underline dark:text-emerald-300">{t('back')}</Link>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <input ref={fileRef} type="file" accept=".csv,text/csv,text/plain" className="sr-only" aria-label={t('file')} onChange={(e) => void pick(e.target.files?.[0])} />
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>{t('chooseFile')}</Button>
          <span className="text-sm text-zinc-600 dark:text-zinc-400">{fileName || t('noFile')}</span>
        </div>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('columns')}</p>
        <SelectField label={t('defaultPlan')} hint={t('defaultPlanHint')} value={planId} onChange={(e) => { setPlanId(e.target.value); reset(); }}>
          <option value="">{t('noDefaultPlan')}</option>
          {plans.data?.filter((p) => p.isActive).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </SelectField>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={createGroups} onChange={(e) => { setCreateGroups(e.target.checked); reset(); }} className="h-5 w-5" />
          {t('createGroups')}
        </label>
        {tooBig && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{t('tooBig')}</p>}
        <InlineError error={run.error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => run.mutate(true)} disabled={!csv || tooBig || run.isPending}>{t('check')}</Button>
          <Button onClick={() => run.mutate(false)} disabled={!canApply || run.isPending}>{t('apply')}</Button>
        </div>
      </Card>
      {fileError && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">{t(`fileErrors.${fileError}` as 'fileErrors.CSV_EMPTY')}</p>}
      {(applied ?? checked) && !fileError && <Summary r={(applied ?? checked)!} applied={!!applied} />}
      {(applied ?? checked) && !fileError && <Problems r={(applied ?? checked)!} />}
      {passwords.length > 0 && (
        <Card className="flex flex-col gap-2">
          <p className="font-semibold">{t('passwordsTitle', { count: passwords.length })}</p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('passwordsBody')}</p>
          <Button variant="secondary" className="self-start" onClick={() => downloadText('new-passwords.csv', toCsv([[t('username'), t('password')], ...passwords.map((x) => [x.username, x.password!])]))}>
            {t('downloadPasswords')}
          </Button>
        </Card>
      )}
    </>
  );
}

export function ImportScreen() {
  return (
    <NeedsTenant>
      <Import />
    </NeedsTenant>
  );
}
