import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { CustomerAccountView } from './customer-account';

const permissions = { viewUsage: true, viewLedger: true, renew: true, buyAddOns: false, changePassword: false };
const me = { username: 'ali', fullName: 'Ali', status: 'ACTIVE', plan: { code: 'M', name: 'Monthly', price: '5000.00' }, expiresAt: '2027-01-01T00:00:00.000Z', daysLeft: 9, balance: '7000.00', permissions };
const ledger = on('GET', /\/app\/ledger/, { body: { balance: '7000.00', items: [{ id: 'e1', kind: 'TOPUP', amount: '7000.00', balanceAfter: '7000.00', createdAt: '2026-12-20T10:00:00.000Z' }], nextCursor: null } });
const signIn = () => {
  fireEvent.change(screen.getByLabelText('User name'), { target: { value: 'ali' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
};

describe("a customer's account", () => {
  beforeEach(() => window.sessionStorage.clear());

  it('signs in and shows the balance, the plan and the movements the provider allows', async () => {
    const { calls } = stubApi(on('POST', /\/app\/login$/, { body: { accessToken: 'tok' } }), on('GET', /\/app\/me$/, { body: me }), ledger);
    renderScreen(<CustomerAccountView />);
    signIn();
    expect((await screen.findByTestId('balance')).textContent).toContain('7,000');
    expect(await screen.findByText(/Top-up/)).toBeTruthy();
    expect(screen.queryByText('Extras')).toBeNull();
    expect(screen.queryByLabelText('Current password')).toBeNull();
    expect(new Headers(calls.find((c) => /app\/me/.test(String(c.url)))!.init!.headers).get('authorization')).toBe('Bearer tok');
  });

  it('renews only after a second press, and a retry sends the same key', async () => {
    window.sessionStorage.setItem('kn_customer', 'tok');
    const { calls } = stubApi(on('GET', /\/app\/me$/, { body: me }), ledger, on('POST', /\/app\/renew$/, { status: 503, body: { message: 'x' } }));
    renderScreen(<CustomerAccountView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Renew from my balance' }));
    const renewals = () => calls.filter((c) => /app\/renew/.test(String(c.url)));
    expect(renewals()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(renewals()).toHaveLength(2));
    const keys = renewals().map((c) => new Headers(c.init!.headers).get('idempotency-key'));
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });

  it('says why it cannot sign in, and asks again when the session ended', async () => {
    stubApi(on('POST', /\/app\/login$/, { status: 403, body: { code: 'APP_NOT_ENABLED', message: 'x' } }));
    const first = renderScreen(<CustomerAccountView />);
    signIn();
    expect(await screen.findByText(/not switched on customer accounts/)).toBeTruthy();
    first.unmount();
    window.sessionStorage.setItem('kn_customer', 'old');
    stubApi(on('GET', /\/app\/me$/, { status: 401, body: { message: 'x' } }));
    renderScreen(<CustomerAccountView />);
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
  });
});
