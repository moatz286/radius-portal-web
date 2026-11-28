import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { useErrorText } from '@/components/admin/use-error-text';
import { apiErrorFrom, ApiError } from './api-client';
import { ERROR_CODES, errorMessageKey, validationDetail } from './error-codes';

function Show({ error }: { error: unknown }) {
  const text = useErrorText();
  return <p data-testid="msg">{text(error)}</p>;
}
const show = (error: unknown, locale: 'en' | 'ar' = 'en') => {
  renderScreen(<Show error={error} />, { locale });
  return screen.getByTestId('msg').textContent;
};

describe('reading an error answer', () => {
  it('keeps the code and the extra fields, and ignores statusCode and error', () => {
    const e = apiErrorFrom(402, { statusCode: 402, error: 'Payment Required', message: 'Insufficient balance', code: 'WALLET_INSUFFICIENT', available: '500.00' }, 'x');
    expect(e.code).toBe('WALLET_INSUFFICIENT');
    expect(e.extra).toEqual({ available: '500.00' });
    expect(e.message).toBe('Insufficient balance');
  });
  it('has no code for a validation error, and joins a list of messages', () => {
    const e = apiErrorFrom(400, { statusCode: 400, message: ['quantity must be at least 1', 'planId must be a UUID'] }, 'x');
    expect(e.code).toBeNull();
    expect(e.message).toBe('quantity must be at least 1; planId must be a UUID');
    expect(validationDetail(e)).toContain('quantity');
  });
  it('copes with an answer that is not JSON', () => {
    expect(apiErrorFrom(502, null, 'Bad Gateway').message).toBe('Bad Gateway');
  });
});

describe('which message an error gets', () => {
  it.each(ERROR_CODES)('has an English and an Arabic message for %s, and never shows the API text', (code) => {
    const e = new ApiError(409, 'THE ENGLISH TEXT FROM THE API', code, { available: '500.00', retailTotal: '2000.00', received: '1500.00' });
    expect(errorMessageKey(e)).toBe(`code.${code}`);
    for (const locale of ['en', 'ar'] as const) {
      const text = show(e, locale);
      expect(text).toBeTruthy();
      expect(text).not.toContain('THE ENGLISH TEXT');
      expect(text).not.toContain('code.');
      document.body.innerHTML = '';
    }
  });

  it('fills in the available amount, left to right, for WALLET_INSUFFICIENT', () => {
    expect(show(new ApiError(402, 'x', 'WALLET_INSUFFICIENT', { available: '1500.00' }))).toContain('1,500 SDG');
    document.body.innerHTML = '';
    expect(show(new ApiError(402, 'x', 'WALLET_INSUFFICIENT', { available: '1500.00' }), 'ar')).toContain('⁦1,500 SDG⁩');
  });

  it('fills in the price and the cash received for TENDER_TOO_LOW', () => {
    const text = show(new ApiError(400, 'x', 'TENDER_TOO_LOW', { retailTotal: '2000.00', received: '1500.00' }));
    expect(text).toContain('1,500 SDG');
    expect(text).toContain('2,000 SDG');
  });

  it('uses the status when the code is one it does not know yet (new codes may be added)', () => {
    expect(errorMessageKey(new ApiError(409, 'x', 'SOMETHING_NEW'))).toBe('conflict');
    expect(errorMessageKey(new ApiError(403, 'x', 'SOMETHING_NEW'))).toBe('forbidden');
  });

  it('maps the plain statuses', () => {
    const k = (s: number) => errorMessageKey(new ApiError(s, 'x'));
    expect([k(0), k(401), k(402), k(403), k(404), k(409), k(400), k(429), k(500), k(503), k(418)]).toEqual(['network', 'signedOut', 'insufficient', 'forbidden', 'notFound', 'conflict', 'invalid', 'tooMany', 'unavailable', 'unavailable', 'generic']);
    expect(errorMessageKey(new Error('boom'))).toBe('generic');
  });
});
