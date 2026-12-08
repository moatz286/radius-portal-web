import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen, SUPER } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import type { ProviderPayment } from '@/lib/admin-types';
import { BillingScreen } from './billing';
import { PaymentsScreen } from './payments';
import { OwnerAccountCard } from './provider-payments';

const INVOICE = { id: 'i1', tenantId: 't1', tier: 'P100', amount: '50000.00', periodStart: '2026-12-01T00:00:00.000Z', periodEnd: '2027-01-01T00:00:00.000Z', dueAt: '2026-12-15T00:00:00.000Z', status: 'OPEN', paidAt: null, method: null, reference: null, note: null };
const BILLING = { billing: { tier: 'P100', price: '50000.00', graceDays: 3, autoInvoice: true, suspendedForDebt: false }, status: 'ACTIVE', owing: '50000.00', nextDueAt: INVOICE.dueAt, invoices: [INVOICE] };
const ACCOUNT = { bankName: 'Bank of Khartoum', accountName: 'Owner Co', accountNumber: '2414011', note: null };
const pay = (o: Partial<ProviderPayment> = {}): ProviderPayment => ({
  id: 'p1', tenantId: 't1', tenant: { name: 'Blue Net', slug: 'blue-net' }, invoiceId: 'i1',
  invoice: { amount: '50000.00', tier: 'P100', periodStart: INVOICE.periodStart, periodEnd: INVOICE.periodEnd },
  amount: '50000', reference: 'TRX-1', note: null, status: 'PENDING', rejectReason: null, createdAt: '2026-12-08T10:00:00.000Z', decidedAt: null, imageUrl: '/billing/payments/p1/image', ...o,
});

describe('a provider paying the platform owner', () => {
  it('shows the account to pay into, and what happened to each receipt sent, with the reason when refused', async () => {
    stubApi(
      on('GET', /\/billing$/, { body: BILLING }),
      on('GET', /billing\/account$/, { body: ACCOUNT }),
      on('GET', /billing\/payments$/, { body: [pay({ status: 'REJECTED', rejectReason: 'The amount does not match', decidedAt: '2026-12-08T11:00:00.000Z' }), pay({ id: 'p2', reference: 'TRX-0', status: 'APPROVED' })] }),
    );
    renderScreen(<BillingScreen />);
    expect(await screen.findByText('Pay into this account')).toBeTruthy();
    for (const v of ['Bank of Khartoum', 'Owner Co', '2414011']) expect(screen.getByText(v)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Copy' })).toHaveLength(3);
    expect(await screen.findByText('Refused')).toBeTruthy();
    expect(screen.getByText('Accepted')).toBeTruthy();
    expect(screen.getByText('Reason: The amount does not match')).toBeTruthy();
  });

  it('sends a receipt with the reference, the amount and the picture, as the picture itself', async () => {
    const { calls } = stubApi(
      on('GET', /\/billing$/, { body: BILLING }),
      on('GET', /billing\/account$/, { body: ACCOUNT }),
      on('GET', /billing\/payments$/, { body: [] }),
      on('POST', /billing\/payments$/, { body: pay(), status: 201 }),
    );
    renderScreen(<BillingScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'I paid — send receipt' }));
    const dialog = await screen.findByRole('dialog');
    const send = within(dialog).getByRole('button', { name: 'Send receipt' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Transfer reference'), { target: { value: 'TRX-77' } });
    const file = new File([new Uint8Array([0xff, 0xd8, 1, 2])], 'r.jpg', { type: 'image/jpeg' });
    fireEvent.change(within(dialog).getByLabelText('Receipt picture'), { target: { files: [file] } });
    await waitFor(() => expect(send.disabled).toBe(false));
    fireEvent.click(send);
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    const post = calls.find((c) => c.init?.method === 'POST')!;
    expect(post.url.searchParams.get('invoiceId')).toBe('i1');
    expect(post.url.searchParams.get('reference')).toBe('TRX-77');
    expect(post.url.searchParams.get('amount')).toBe('50000');
    expect((post.init?.headers as Record<string, string>)['content-type']).toBe('image/jpeg');
  });
});

describe('the platform owner reviewing providers\' payments', () => {
  it('opens on the providers\' payments, and accepts one after asking', async () => {
    const { calls } = stubApi(on('GET', /billing\/payments$/, { body: [pay()] }), on('POST', /billing\/payments\/p1\/approve$/, { body: pay({ status: 'APPROVED' }), status: 201 }));
    renderScreen(<PaymentsScreen />, { user: SUPER });
    expect(await screen.findByText('Blue Net')).toBeTruthy();
    expect(screen.getByText('TRX-1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Blue Net's invoice/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(calls.some((c) => c.url.pathname.endsWith('/p1/approve'))).toBe(true));
  });

  it('cannot refuse without a reason, and sends it', async () => {
    const { calls } = stubApi(on('GET', /billing\/payments$/, { body: [pay({ amount: '40000' })] }), on('POST', /billing\/payments\/p1\/reject$/, { body: pay({ status: 'REJECTED' }), status: 201 }));
    renderScreen(<PaymentsScreen />, { user: SUPER });
    expect(await screen.findByText(/Amount differs from the invoice/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Refuse' }));
    const dialog = await screen.findByRole('dialog');
    const go = within(dialog).getByRole('button', { name: 'Refuse' }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Reason (the provider sees it)'), { target: { value: 'Short by 10000' } });
    fireEvent.click(go);
    await waitFor(() => expect(calls.some((c) => c.url.pathname.endsWith('/p1/reject'))).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.url.pathname.endsWith('/p1/reject'))!.init?.body))).toEqual({ reason: 'Short by 10000' });
  });

  it('saves the account providers pay into', async () => {
    const { calls } = stubApi(on('GET', /platform\/account$/, { body: null }), on('PUT', /platform\/account$/, { body: ACCOUNT }));
    renderScreen(<OwnerAccountCard />, { user: SUPER });
    fireEvent.change(await screen.findByLabelText('Bank / wallet name'), { target: { value: 'Bank of Khartoum' } });
    fireEvent.change(screen.getByLabelText('Account holder name'), { target: { value: 'Owner Co' } });
    fireEvent.change(screen.getByLabelText('Account number'), { target: { value: '2414011' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PUT')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init?.method === 'PUT')!.init?.body))).toEqual({ bankName: 'Bank of Khartoum', accountName: 'Owner Co', accountNumber: '2414011' });
  });
});
