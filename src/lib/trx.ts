/** The transaction number printed on a Bankak receipt ("Trx. ID" / "رقم العملية"): 11 digits. */
export const TRX_LENGTH = 11;

const ARABIC_INDIC = /[٠-٩]/g;
const PERSIAN = /[۰-۹]/g;

/** Western digits for Arabic-Indic and Persian ones, which phones with an Arabic keyboard type. */
export function toWesternDigits(s: string): string {
  return s
    .replace(ARABIC_INDIC, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(PERSIAN, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** What to show while the customer types: digits only, at most 11. */
export function cleanTrxInput(input: string): string {
  return toWesternDigits(input).replace(/\D/g, '').slice(0, TRX_LENGTH);
}

/** The transaction number, or null when it is not exactly 11 digits. Spaces and a leading # are ignored. */
export function normalizeTrxId(input: string): string | null {
  const digits = toWesternDigits(input).replace(/[\s#]/g, '');
  return /^\d{11}$/.test(digits) ? digits : null;
}
