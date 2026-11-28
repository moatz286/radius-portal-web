import { toWesternDigits } from './trx';

/** While typing an amount: Western digits, one decimal point, at most two decimals. Arabic decimal and thousands marks are understood. */
export function cleanAmountInput(input: string): string {
  const s = toWesternDigits(input).replace(/[٫]/g, '.').replace(/[٬,\s]/g, '').replace(/[^\d.]/g, '');
  const [whole, ...rest] = s.split('.');
  return rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole;
}

/** The amount as the API wants it ("1500", "1500.5"), or null when it is empty, zero or malformed. */
export function parseAmount(input: string): string | null {
  const s = cleanAmountInput(input);
  return /^\d{1,12}(\.\d{1,2})?$/.test(s) && Number(s) > 0 ? s : null;
}

/** Whole numbers typed in any digits ("٥٠" -> 50), or NaN. */
export function parseInteger(input: string): number {
  const s = toWesternDigits(input).replace(/[\s,٬]/g, '');
  return /^\d+$/.test(s) ? Number(s) : NaN;
}

/** A voucher code or search text: Western digits, capitals, no spaces. */
export function cleanCodeInput(input: string): string {
  return toWesternDigits(input).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/** Cash typed by a person: an amount of zero or more, at most two decimals ("0" is allowed, unlike parseAmount), or null. */
export function parseMoney(input: string): string | null {
  const s = cleanAmountInput(input);
  return /^\d{1,12}(\.\d{1,2})?$/.test(s) ? s : null;
}
