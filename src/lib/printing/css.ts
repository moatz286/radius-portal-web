import type { BatchLayout } from '../admin-types';

/** Page widths for each voucher layout: two thermal rolls and an A4 sheet. */
export const LAYOUT_WIDTH: Record<BatchLayout, string> = { T58: '58mm', T80: '80mm', A4: '210mm' };

/**
 * Print rules for the voucher sheet. Only the sheet prints; the rest of the page is hidden. Thermal
 * layouts use one ticket per page so the printer cuts between vouchers.
 */
export function printCss(layout: BatchLayout): string {
  const thermal = layout !== 'A4';
  return `
@media print {
  @page { size: ${thermal ? `${LAYOUT_WIDTH[layout]} auto` : 'A4'}; margin: ${thermal ? '2mm' : '10mm'}; }
  body * { visibility: hidden !important; }
  .print-area, .print-area * { visibility: visible !important; }
  .print-area { position: absolute; inset-inline-start: 0; top: 0; width: 100%; color: #000; background: #fff; }
  .ticket { ${thermal ? 'page-break-after: always; break-after: page;' : 'break-inside: avoid;'} }
}`;
}
