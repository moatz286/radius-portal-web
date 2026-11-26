import { ApiError } from '@/lib/api-client';

export type ErrorContext = 'purchase' | 'upload' | 'load';

/** Which message to show for a failed call. The API's own wording is English: it is used only to tell cases apart. */
export function errorKey(error: unknown, context: ErrorContext): string {
  if (!(error instanceof ApiError)) return 'errors.generic';
  const { status, message } = error;
  if (status === 0) return message.includes('NEXT_PUBLIC_API_BASE_URL') ? 'errors.unavailable' : 'errors.network';
  if (status === 429) return 'errors.tooMany';
  if (status === 413) return 'errors.fileTooLarge';
  if (status === 415) return 'errors.fileType';
  if (status === 410) return 'errors.expired';
  if (status === 404) return 'errors.notFound';
  if (status === 409) {
    if (context === 'purchase') return 'errors.notAccepting';
    if (/already waiting/i.test(message)) return 'errors.awaiting';
    if (/too many receipts/i.test(message)) return 'errors.tooManyReceipts';
    return 'errors.duplicate';
  }
  if (status >= 500) return 'errors.unavailable';
  return 'errors.generic';
}
