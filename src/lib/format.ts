/**
 * Numbers are shown with Western digits in both languages: that is what a Bankak receipt, a bank
 * statement and a router all show, so a customer can compare them at a glance.
 */
const numberFormat = (locale: string) => new Intl.NumberFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en-US', { maximumFractionDigits: 2 });

/**
 * Keeps a value reading left to right inside an Arabic sentence. Without it the bidirectional algorithm puts
 * the currency before the number ("SDG 1,500"), the opposite of how the bank and the receipt write it.
 */
export function isolateLtr(text: string): string {
  return `\u2066${text}\u2069`;
}

/** "1500.00" as "1,500" (and "1500.50" as "1,500.5"), without the currency. */
export function formatAmount(amount: string, locale: string): string {
  return numberFormat(locale).format(Number(amount));
}

export interface Quantity {
  unit: 'days' | 'hours' | 'minutes';
  count: number;
}

/** A length of time as the largest whole unit it divides into: 86400 -> 1 day, 5400 -> 90 minutes. */
export function describeDuration(seconds: number): Quantity {
  if (seconds % 86_400 === 0 && seconds >= 86_400) return { unit: 'days', count: seconds / 86_400 };
  if (seconds % 3600 === 0 && seconds >= 3600) return { unit: 'hours', count: seconds / 3600 };
  return { unit: 'minutes', count: Math.max(1, Math.round(seconds / 60)) };
}

export interface Speed {
  unit: 'mbps' | 'kbps';
  value: number;
}

/** 2048 kbit/s is 2 Mbit/s; 512 stays in kbit/s. */
export function describeSpeed(kbps: number): Speed {
  return kbps >= 1000 ? { unit: 'mbps', value: Math.round((kbps / 1000) * 10) / 10 } : { unit: 'kbps', value: kbps };
}

export interface DataSize {
  unit: 'gb' | 'mb';
  value: number;
}

/** A data cap in MiB: 1024 -> 1 GB, 500 -> 500 MB. */
export function describeData(mib: number): DataSize {
  return mib >= 1024 ? { unit: 'gb', value: Math.round((mib / 1024) * 10) / 10 } : { unit: 'mb', value: mib };
}

/** Time left as m:ss, or h:mm:ss from an hour up. Never negative. */
export function formatCountdown(msLeft: number): string {
  const total = Math.max(0, Math.floor(msLeft / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}

/** An account number in the groups the bank shows it in: 1113022339320001 -> 1113 0223 3932 0001. */
export function groupAccount(account: string): string {
  const digits = account.replace(/\s/g, '');
  return /^\d{16}$/.test(digits) ? digits.replace(/(\d{4})(?=\d)/g, '$1 ') : account.trim();
}

/** Online time as h:mm, or d h for long spans: 5400 -> "1:30". */
export function formatSeconds(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}`;
}

export interface Bytes {
  unit: 'gb' | 'mb' | 'kb';
  value: number;
}

/** A traffic count: 1 GB = 1024^3 bytes, as routers count. */
export function describeBytes(bytes: number): Bytes {
  if (bytes >= 1024 ** 3) return { unit: 'gb', value: Math.round((bytes / 1024 ** 3) * 100) / 100 };
  if (bytes >= 1024 ** 2) return { unit: 'mb', value: Math.round((bytes / 1024 ** 2) * 10) / 10 };
  return { unit: 'kb', value: Math.round(bytes / 1024) };
}

/** Sums two-decimal money strings without floating point drift. */
export function sumMoney(amounts: string[]): string {
  const cents = amounts.reduce((s, a) => s + Math.round(Number(a) * 100), 0);
  return (cents / 100).toFixed(2);
}

/** "1500.00" as "1,500 SDG", kept left to right so it reads the same inside an Arabic sentence. */
export function formatMoney(amount: string, locale: string, currency = 'SDG'): string {
  return isolateLtr(`${formatAmount(amount, locale)} ${currency}`);
}
