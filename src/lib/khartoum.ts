/** Sudan keeps UTC+2 all year, so every date and time in the admin and point-of-sale screens is shown in Khartoum time. */
export const TIME_ZONE = 'Africa/Khartoum';

const loc = (locale: string) => (locale === 'ar' ? 'ar-u-nu-latn' : 'en-GB');

export function formatDateTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(loc(locale), { timeZone: TIME_ZONE, dateStyle: 'medium', timeStyle: 'short', hour12: false }).format(d);
}

export function formatTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat(loc(locale), { timeZone: TIME_ZONE, timeStyle: 'short', hour12: false }).format(new Date(iso));
}

/** A calendar day (YYYY-MM-DD) shown as a date, without the time-zone shift a plain `new Date('2026-11-27')` would add. */
export function formatDay(day: string, locale: string): string {
  return new Intl.DateTimeFormat(loc(locale), { timeZone: 'UTC', dateStyle: 'medium' }).format(new Date(`${day}T00:00:00Z`));
}

/** The Khartoum calendar day of an instant, as YYYY-MM-DD. */
export function khartoumDay(at: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
