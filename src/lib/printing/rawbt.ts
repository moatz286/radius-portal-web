/**
 * RawBT is an Android app that prints raw ESC/POS to a paired Bluetooth printer. A link with its `rawbt:` scheme hands
 * the bytes over without the print dialog, which is what a counter needs between customers.
 */
export function rawbtUrl(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return `rawbt:base64,${btoa(binary)}`;
}

export type PrintMode = 'browser' | 'rawbt';
export interface PrintPrefs {
  mode: PrintMode;
  layout: 'A4' | 'T58' | 'T80';
}

const KEY = 'pos_print_prefs';
const DEFAULT: PrintPrefs = { mode: 'browser', layout: 'T80' };

/** A preference, not a secret: kept in the browser so the counter keeps its printer choice. */
export function loadPrintPrefs(): PrintPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<PrintPrefs> | null;
    return { mode: v?.mode === 'rawbt' ? 'rawbt' : 'browser', layout: v?.layout === 'A4' || v?.layout === 'T58' ? v.layout : 'T80' };
  } catch {
    return DEFAULT;
  }
}

export function savePrintPrefs(p: PrintPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* not remembered */
  }
}
