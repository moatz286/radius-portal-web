import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { errorKey } from './errors';

describe('which message a failure gets', () => {
  const e = (status: number, message = '') => new ApiError(status, message);
  it('tells network trouble from a server that is down', () => {
    expect(errorKey(e(0, 'fetch failed'), 'upload')).toBe('errors.network');
    expect(errorKey(e(0, 'NEXT_PUBLIC_API_BASE_URL is not set'), 'load')).toBe('errors.unavailable');
    expect(errorKey(e(503), 'load')).toBe('errors.unavailable');
    expect(errorKey(e(500), 'upload')).toBe('errors.unavailable');
  });
  it('names the cause when the customer can do something about it', () => {
    expect(errorKey(e(429), 'upload')).toBe('errors.tooMany');
    expect(errorKey(e(413), 'upload')).toBe('errors.fileTooLarge');
    expect(errorKey(e(415), 'upload')).toBe('errors.fileType');
    expect(errorKey(e(410), 'upload')).toBe('errors.expired');
    expect(errorKey(e(404), 'load')).toBe('errors.notFound');
  });
  it('tells apart the three kinds of 409 on an upload', () => {
    expect(errorKey(e(409, 'A receipt is already waiting for review'), 'upload')).toBe('errors.awaiting');
    expect(errorKey(e(409, 'Too many receipts were uploaded for this payment; contact the provider'), 'upload')).toBe('errors.tooManyReceipts');
    expect(errorKey(e(409, 'This receipt or Trx. ID was already used for a payment'), 'upload')).toBe('errors.duplicate');
  });
  it('treats a 409 when starting a purchase as "not accepting payments"', () => {
    expect(errorKey(e(409, 'This provider is not accepting payments yet'), 'purchase')).toBe('errors.notAccepting');
  });
  it('falls back to a generic message for anything unexpected', () => {
    expect(errorKey(new Error('boom'), 'upload')).toBe('errors.generic');
    expect(errorKey(e(400, 'bad'), 'upload')).toBe('errors.generic');
  });
});
