'use client';

import { useLocale, useTranslations } from 'next-intl';
import { formatMoney } from '@/lib/format';
import { formatDateTime } from '@/lib/khartoum';
import type { BatchLayout } from '@/lib/admin-types';
import { printCss } from '@/lib/printing/css';
import { concatBytes, ticketBytes } from '@/lib/printing/escpos';
import { rawbtUrl, type PrintMode } from '@/lib/printing/rawbt';

export interface SheetInfo {
  codes: string[];
  layout: BatchLayout;
  planCode: string;
  planName: string;
  price: string;
}

/** The vouchers laid out for paper. Invisible on screen; shown only when the page is printed. */
export function VoucherSheet({ info }: { info: SheetInfo }) {
  const t = useTranslations('Admin.print');
  const locale = useLocale();
  const now = formatDateTime(new Date().toISOString(), locale);
  return (
    <>
      <style>{printCss(info.layout)}</style>
      <div className="print-area hidden print:block" dir="ltr" aria-hidden>
        <div className={info.layout === 'A4' ? 'grid grid-cols-3 gap-2' : ''}>
          {info.codes.map((c) => (
            <div key={c} className="ticket border border-dashed border-zinc-400 p-2 text-center">
              <p className="text-xs">{t('title')}</p>
              <p className="text-xs">
                {info.planCode} · {formatMoney(info.price, 'en')}
              </p>
              <p className="my-2 font-mono text-2xl font-bold tracking-widest">{c}</p>
              <p className="text-[10px]">{now}</p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

/** Prints through the browser's dialog, or hands ESC/POS bytes to RawBT on Android. */
export function printVouchers(info: SheetInfo, mode: PrintMode): void {
  if (mode === 'rawbt') {
    const width = info.layout === 'T58' ? 32 : 48;
    const bytes = concatBytes(info.codes.map((code) => ticketBytes({ code, planCode: info.planCode, planName: info.planName, price: info.price, width })));
    window.location.href = rawbtUrl(bytes);
    return;
  }
  window.print();
}
