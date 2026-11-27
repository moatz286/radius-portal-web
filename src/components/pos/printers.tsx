'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { loadPrintPrefs, savePrintPrefs, type PrintPrefs } from '@/lib/printing/rawbt';
import { VoucherSheet, printVouchers } from '@/components/print/voucher-sheet';
import { PageHeader } from '@/components/ui/states';
import { Button, Card, SelectField } from '@/components/ui/ui';

export function PrintersScreen() {
  const t = useTranslations('Pos.printers');
  const [prefs, setPrefs] = useState<PrintPrefs>(loadPrintPrefs);
  const update = (p: PrintPrefs) => { setPrefs(p); savePrintPrefs(p); };
  const test = { codes: ['TEST1234'], layout: prefs.layout, planCode: 'TEST', planName: 'Test', price: '0' };
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <Card className="flex flex-col gap-3">
        <SelectField label={t('mode')} hint={prefs.mode === 'rawbt' ? t('rawbtHint') : t('browserHint')} value={prefs.mode} onChange={(e) => update({ ...prefs, mode: e.target.value as PrintPrefs['mode'] })}>
          <option value="browser">{t('browser')}</option>
          <option value="rawbt">{t('rawbt')}</option>
        </SelectField>
        <SelectField label={t('layout')} value={prefs.layout} onChange={(e) => update({ ...prefs, layout: e.target.value as PrintPrefs['layout'] })}>
          <option value="T80">{t('T80')}</option>
          <option value="T58">{t('T58')}</option>
          <option value="A4">{t('A4')}</option>
        </SelectField>
        <Button onClick={() => printVouchers(test, prefs.mode)} className="self-start">{t('test')}</Button>
        <VoucherSheet info={test} />
      </Card>
    </>
  );
}
