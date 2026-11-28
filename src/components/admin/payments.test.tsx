import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { on, stubApi } from '@/test/render';
import { renderScreen } from '@/test/admin';
import type { Receipt } from '@/lib/admin-types';
import { PaymentsScreen } from './payments';

const receipt = (over: Partial<Receipt> = {}): Receipt => ({
  id: 'r1', claimedTrxId: '12345678901', decision: 'PENDING', rejectReason: null, uploadedAt: '2026-11-27T10:00:00Z', imageUrl: '/payments/receipts/r1/image',
  checks: [{ code: 'amount_exact', result: 'pass', detail: 'ok' }, { code: 'trx_unused', result: 'unverified', detail: '' }, { code: 'to_account', result: 'fail', detail: 'different account' }],
  parsed: { trxId: '12345678901', amountMinor: 150_000, localDate: '2026-11-27', localTime: '12:00:00', occurredAt: null, fromAccount: '1', toAccount: '1113022339320001', status: 'SUCCESS', issues: [] },
  reference: { id: 'ref1', code: 'K7M2QX', kind: 'ONLINE_SALE', amount: '1500.00', status: 'AWAITING_REVIEW', expiresAt: '2026-11-28T10:00:00Z' }, ...over,
});
const queue = (items: Receipt[]) => on('GET', /\/api\/v1\/payments\/receipts$/, { body: { items, nextCursor: null } });

describe('payment review', () => {
  it('shows each receipt with what was read from the picture and the checks', async () => {
    stubApi(queue([receipt()]));
    renderScreen(<PaymentsScreen />);
    expect(await screen.findByText('K7M2QX')).toBeTruthy();
    expect(screen.getByText('The amount is exact')).toBeTruthy();
    expect(screen.getByText('Passed')).toBeTruthy();
    expect(screen.getByText('Failed')).toBeTruthy();
    expect(screen.getByText('Not checked')).toBeTruthy();
    expect(screen.getAllByText('12345678901')).toHaveLength(2); // typed and read
    expect(screen.queryByText(/different from the one the customer typed/)).toBeNull();
  });

  it('warns when the number on the picture is not the one the customer typed', async () => {
    stubApi(queue([receipt({ parsed: { ...receipt().parsed!, trxId: '99999999999' } })]));
    renderScreen(<PaymentsScreen />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/different from the one the customer typed/)).toBeTruthy();
  });

  it('asks before approving, then approves', async () => {
    const { calls } = stubApi(queue([receipt()]), on('POST', /receipts\/r1\/approve$/, { body: { status: 'PAID' } }));
    renderScreen(<PaymentsScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/You confirm that .*1,500 SDG.* reached your account/)).toBeTruthy();
    expect(calls.some((c) => c.url.pathname.endsWith('/approve'))).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST' && c.url.pathname === '/api/v1/payments/receipts/r1/approve')).toBe(true));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('cannot reject without a reason, and sends the reason', async () => {
    const { calls } = stubApi(queue([receipt()]), on('POST', /receipts\/r1\/reject$/, { body: { status: 'REJECTED' } }));
    renderScreen(<PaymentsScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }));
    const dialog = screen.getByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Reject' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: 'Amount does not match' } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    await waitFor(() => expect(calls.find((c) => c.url.pathname.endsWith('/reject'))).toBeTruthy());
    expect(JSON.parse(String(calls.find((c) => c.url.pathname.endsWith('/reject'))!.init?.body))).toEqual({ reason: 'Amount does not match' });
  });

  it('shows why an approval failed and keeps the dialog open', async () => {
    stubApi(queue([receipt()]), on('POST', /approve$/, { status: 409, body: { statusCode: 409, message: 'This Trx. ID was already used', code: 'PAYMENT_ALREADY_COMPLETE' } }));
    renderScreen(<PaymentsScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('This payment is already complete.')).toBeTruthy();
    expect(screen.queryByText('This Trx. ID was already used')).toBeNull(); // the API's English text is not shown
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('says so when nothing is waiting, and loads the other tabs', async () => {
    const { calls } = stubApi(queue([]));
    renderScreen(<PaymentsScreen />);
    expect(await screen.findByText('No receipts waiting')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Rejected' }));
    expect(await screen.findByText('Nothing rejected')).toBeTruthy();
    expect(calls.some((c) => c.url.searchParams.get('decision') === 'REJECTED')).toBe(true);
  });

  it('has an error state with a retry', async () => {
    stubApi(on('GET', /receipts$/, { status: 500, body: { message: 'boom' } }));
    renderScreen(<PaymentsScreen />);
    expect(await screen.findByText('The service is not available right now. Please try again in a moment.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('works in Arabic', async () => {
    stubApi(queue([receipt()]));
    renderScreen(<PaymentsScreen />, { locale: 'ar' });
    expect(await screen.findByText('مراجعة المدفوعات')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'قبول' })).toBeTruthy();
  });

  it('asks a platform operator to choose a provider first, without calling the API', async () => {
    const { calls } = stubApi(queue([]));
    renderScreen(<PaymentsScreen />, { user: { id: 'u0', tenantId: null, resellerId: null, role: 'SUPER_ADMIN', email: 'r@p.test', locale: 'en' } });
    expect(screen.getByText('Choose a provider first')).toBeTruthy();
    expect(calls).toHaveLength(0);
  });
});
