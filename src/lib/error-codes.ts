import { ApiError } from './api-client';

/** The error codes the API documents (docs/frontend-api.md). New ones may be added later: an unknown code falls back to its status. */
export const ERROR_CODES = [
  'WALLET_INSUFFICIENT',
  'IDEMPOTENCY_KEY_REUSED',
  'TENDER_TOO_LOW',
  'SALE_ALREADY_REFUNDED',
  'REFUND_VOUCHERS_IN_USE',
  'VOUCHER_NOT_REISSUABLE',
  'RECEIPT_ALREADY_PENDING',
  'RECEIPT_TOO_MANY',
  'RECEIPT_DUPLICATE_TRX',
  'PAYMENT_ALREADY_COMPLETE',
  'PAYMENT_NOT_OPEN',
  'PAYMENT_EXPIRED',
  'SESSION_ALREADY_QUEUED',
  'SHIFT_ALREADY_OPEN',
  'SHIFT_CLOSED',
  'NO_OPEN_SHIFT',
  'CHARGE_ALREADY_REFUNDED',
  'CHARGE_NOT_REFUNDABLE',
  'REFUND_NOT_LATEST',
  'STAFF_ROLE_IN_USE',
  'DEVICE_HAS_OPEN_SESSIONS',
  'SUBSCRIBER_USERNAME_TAKEN',
  'SUBSCRIBER_DISABLED',
  'SUBSCRIBER_ONLINE',
  'LIMIT_REACHED',
  'SUBSCRIBER_NOT_ACTIVE',
  'SUBSCRIBER_BALANCE_INSUFFICIENT',
  'TENANT_NOT_EMPTY',
  'OWNER_NOT_FOUND',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const isKnownCode = (code: string | null | undefined): code is ErrorCode => !!code && (ERROR_CODES as readonly string[]).includes(code);

/** The code of an API error, or null. Never reads the English message. */
export function codeOf(error: unknown): string | null {
  return error instanceof ApiError ? error.code : null;
}

export const hasCode = (error: unknown, code: ErrorCode) => codeOf(error) === code;

/** A money field some codes carry (`available`, `retailTotal`, `received`), or null. */
export function moneyField(error: unknown, field: string): string | null {
  if (!(error instanceof ApiError)) return null;
  const v = error.extra[field];
  return typeof v === 'string' || typeof v === 'number' ? String(v) : null;
}

/**
 * Which message (under Admin.errors) a failed call gets: the documented code first, then the HTTP status.
 * `code.X` is a known code; the rest are the plain statuses.
 */
export function errorMessageKey(error: unknown): string {
  if (!(error instanceof ApiError)) return 'generic';
  if (isKnownCode(error.code)) return `code.${error.code}`;
  const { status } = error;
  if (status === 0) return error.message.includes('NEXT_PUBLIC_API_BASE_URL') ? 'unavailable' : 'network';
  if (status === 401) return 'signedOut';
  if (status === 402) return 'insufficient';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  if (status === 409) return 'conflict';
  if (status === 400 || status === 422) return 'invalid';
  if (status === 429) return 'tooMany';
  if (status >= 500) return 'unavailable';
  return 'generic';
}

/** The API's English text, shown only for a validation error (400/422 without a code): it names the bad field. */
export function validationDetail(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.code || isKnownCode(error.code)) return null;
  return error.status === 400 || error.status === 422 ? error.message : null;
}
