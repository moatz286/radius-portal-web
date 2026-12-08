import { ApiError } from '@/lib/api-client';

export type ErrorContext = 'purchase' | 'upload' | 'load' | 'signup';

/**
 * Which message to show for a failed call. It switches on the API's `code` (docs/frontend-api.md), never on the
 * English `message`, then falls back to the HTTP status.
 */
export function errorKey(error: unknown, context: ErrorContext): string {
  if (!(error instanceof ApiError)) return 'errors.generic';
  const { status, code } = error;
  switch (code) {
    case 'RECEIPT_ALREADY_PENDING':
      return 'errors.awaiting';
    case 'RECEIPT_TOO_MANY':
      return 'errors.tooManyReceipts';
    case 'RECEIPT_DUPLICATE_TRX':
      return 'errors.duplicate';
    case 'PAYMENT_EXPIRED':
      return 'errors.expired';
    case 'PAYMENT_ALREADY_COMPLETE':
      return 'errors.alreadyPaid';
    case 'PAYMENT_NOT_OPEN':
      return 'errors.notOpen';
    case 'EMAIL_TAKEN':
      return 'errors.emailTaken';
    case 'TENANT_SLUG_TAKEN':
      return 'errors.slugTaken';
    case 'TENANT_SLUG_RESERVED':
      return 'errors.slugReserved';
  }
  if (status === 0) return error.message.includes('NEXT_PUBLIC_API_BASE_URL') ? 'errors.unavailable' : 'errors.network';
  if (status === 429) return 'errors.tooMany';
  if (status === 413) return 'errors.fileTooLarge';
  if (status === 415) return 'errors.fileType';
  if (status === 410) return 'errors.expired';
  if (status === 404) return 'errors.notFound';
  // A 409 with no known code: when starting a purchase it means the provider takes no online payments yet.
  if (status === 409) return context === 'purchase' ? 'errors.notAccepting' : context === 'signup' ? 'errors.generic' : 'errors.duplicate';
  if (status >= 500) return 'errors.unavailable';
  return 'errors.generic';
}
