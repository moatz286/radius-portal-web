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
  /** Cards per row on A4 (1 to 12); 3 when not given. More columns print smaller cards. */
  columns?: number;
}

/** The vouchers laid out for paper. Invisible on screen; shown only when the page is printed. */
export function VoucherSheet({ info }: { info: SheetInfo }) {
  const t = useTranslations('Admin.print');
  const locale = useLocale();
  const now = formatDateTime(new Date().toISOString(), locale);
  const columns = Math.min(12, Math.max(1, Math.round(info.columns ?? 3)));
  const dense = columns >= 5;
  return (
    <>
      <style>{printCss(info.layout)}</style>
      <div className="print-area hidden print:block" dir="ltr" aria-hidden>
        <div className={info.layout === 'A4' ? 'grid gap-1' : ''} style={info.layout === 'A4' ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}>
          {info.codes.map((c) => (
            <div key={c} className={`ticket border border-dashed border-zinc-400 text-center ${dense && info.layout === 'A4' ? 'p-0.5' : 'p-2'}`}>
              {!(dense && info.layout === 'A4') && <p className="text-xs">{t('title')}</p>}
              <p className={dense && info.layout === 'A4' ? 'text-[8px] leading-tight' : 'text-xs'}>
                {info.planCode} · {formatMoney(info.price, 'en')}
              </p>
              <p className={`font-mono font-bold ${dense && info.layout === 'A4' ? 'my-0.5 text-[11px] tracking-wide' : 'my-2 text-2xl tracking-widest'}`}>{c}</p>
              {!(dense && info.layout === 'A4') && <p className="text-[10px]">{now}</p>}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

/** Prints a finished HTML page (cards laid out by the server) through a hidden frame, so the rest of the screen is not printed. */
export function printHtmlPage(html: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;inset-inline-end:0;bottom:0;width:0;height:0;border:0';
  frame.srcdoc = html;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000);
  };
  document.body.appendChild(frame);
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
