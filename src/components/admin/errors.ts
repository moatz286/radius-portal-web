import { ApiError } from '@/lib/api-client';

/** Which message (under Admin.errors) to show for a failed call. The API's own wording is English and is used only to tell cases apart. */
export function adminErrorKey(error: unknown): string {
  if (!(error instanceof ApiError)) return 'generic';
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

/** The API's English detail, worth showing next to a 400 or 409 because it names the field or the rule. */
export function errorDetail(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  return error.status === 400 || error.status === 409 || error.status === 422 ? error.message : null;
}
