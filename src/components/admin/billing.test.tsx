import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { BillingView, ProviderInvoice } from '@/lib/admin-types';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { BillingScreen, ProviderInvoicesScreen } from './billing';

const inv = (over: Partial<ProviderInvoice> = {}): ProviderInvoice => ({
  id: 'i1', tenantId: 't1', tier: 'P100', amount: '50000.00', periodStart: '2026-12-01T00:00:00.000Z', periodEnd: '2027-01-01T00:00:00.000Z',
  dueAt: '2099-12-08T00:00:00.000Z', status: 'OPEN', paidAt: null, method: null, reference: null, note: null, tenant: { id: 't1', name: 'Blue Net', slug: 'blue-net', status: 'ACTIVE' }, ...over,
});
const view = (over: Partial<BillingView> = {}): BillingView => ({
  billing: { tier: 'P100', price: '50000.00', graceDays: 3, autoInvoice: true, suspendedForDebt: false }, status: 'ACTIVE', owing: '50000.00', nextDueAt: '2099-12-08T00:00:00.000Z', invoices: [inv()], ...over,
});

describe('provider billing', () => {
  it('shows a provider its package, what it owes and the grace rule', async () => {
    stubApi(on('GET', /\/billing/, { body: view() }));
    renderScreen(<BillingScreen />);
    expect(await screen.findByText(/You owe/)).toBeTruthy();
    expect(screen.getAllByText(/P100/).length).toBeGreaterThan(0);
    expect(screen.getByText(/suspended until it is paid/)).toBeTruthy();
  });

  it('says so when nothing is owed, and when the account is not billed', async () => {
    stubApi(on('GET', /\/billing/, { body: view({ owing: '0.00', nextDueAt: null, invoices: [inv({ status: 'PAID', paidAt: '2026-12-02T00:00:00.000Z' })] }) }));
    const { unmount } = renderScreen(<BillingScreen />);
    expect(await screen.findByText('Paid up. Thank you.')).toBeTruthy();
    unmount();
    stubApi(on('GET', /\/billing/, { body: view({ billing: null, invoices: [] }) }));
    renderScreen(<BillingScreen />);
    expect(await screen.findByText('No package yet')).toBeTruthy();
  });

  it('lets the super admin record a payment on an open invoice', async () => {
    const { calls } = stubApi(
      on('GET', /provider-invoices/, { body: [inv()] }),
      on('POST', /provider-invoices\/i1\/pay$/, { body: { ...inv({ status: 'PAID' }), suspensionLifted: false } }),
    );
    renderScreen(<ProviderInvoicesScreen />);
    expect(await screen.findByText(/Blue Net/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Record payment' }));
    fireEvent.change(screen.getByLabelText('Reference'), { target: { value: 'TX-9' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Record payment' }).at(-1)!);
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toEqual({ method: 'BANK_TRANSFER', reference: 'TX-9' });
  });
});
