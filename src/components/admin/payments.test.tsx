import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { on, stubApi } from '@/test/render';
import { renderScreen } from '@/test/admin';
import type { Receipt } from '@/lib/admin-types';
import { receipt as receiptFx, user as userFx } from '@/test/fixtures';
import { PaymentsScreen } from './payments';

const receipt = receiptFx;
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
    expect(screen.getAllByText('20000000001')).toHaveLength(2); // typed and read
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

  it('shows the plan, the customer device and who reviewed it, and "Automatic" for a system settlement', async () => {
    stubApi(
      on('GET', /\/users$/, { body: [userFx({ id: 'u9', email: 'reviewer@shop.test' })] }),
      queue([
        receipt({ id: 'a', decision: 'APPROVED', reviewedAt: '2026-11-27T11:00:00.000Z', reviewedBy: 'u9' }),
        receipt({ id: 'b', decision: 'APPROVED', reviewedAt: '2026-11-27T11:05:00.000Z', reviewedBy: 'system', plan: null, customerMac: null }),
      ]),
    );
    renderScreen(<PaymentsScreen />);
    expect(await screen.findByText('AA:BB:CC:DD:EE:01')).toBeTruthy();
    expect(screen.getByText('Weekly', { exact: false })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByTestId('reviewed')[0].textContent).toBe('Reviewed by \u2066reviewer@shop.test\u2069, 27 Nov 2026, 13:00'));
    expect(screen.getAllByTestId('reviewed')[1].textContent).toContain('Reviewed by Automatic');
    expect(screen.getByText('Not a plan purchase')).toBeTruthy();
  });

  it('keeps the order the server sends: waiting receipts come oldest first', async () => {
    stubApi(queue([receipt({ id: 'old', reference: { ...receipt().reference, code: 'OLDEST1' } }), receipt({ id: 'new', reference: { ...receipt().reference, code: 'NEWEST2' } })]));
    renderScreen(<PaymentsScreen />);
    await screen.findByText('OLDEST1');
    const codes = screen.getAllByText(/OLDEST1|NEWEST2/).map((n) => n.textContent);
    expect(codes).toEqual(['OLDEST1', 'NEWEST2']);
  });

  it('has an All tab that asks for every decision', async () => {
    const { calls } = stubApi(queue([receipt({ decision: 'REJECTED', rejectReason: 'Wrong amount' })]));
    renderScreen(<PaymentsScreen />);
    await screen.findByText('K7M2QX');
    fireEvent.click(screen.getByRole('tab', { name: 'All' }));
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('decision') === 'ALL')).toBe(true));
    expect(await screen.findByText('Rejected')).toBeTruthy();
  });

  it('filters by Khartoum day and does not run a backwards range', async () => {
    const { calls } = stubApi(queue([]));
    renderScreen(<PaymentsScreen />);
    await screen.findByText('No receipts waiting');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-20' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-27' } });
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('from') === '2026-11-20' && c.url.searchParams.get('to') === '2026-11-27')).toBe(true));
    expect(await screen.findByText('No receipts match these filters.')).toBeTruthy();
    const before = calls.length;
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-01' } });
    expect(await screen.findByText('Choose a start day before the end day.')).toBeTruthy();
    expect(calls.length).toBe(before);
  });

  it('searches by Trx. ID only when all 11 digits are in, and converts Arabic digits', async () => {
    const { calls } = stubApi(queue([receipt()]));
    renderScreen(<PaymentsScreen />);
    await screen.findByText('K7M2QX');
    const box = screen.getByLabelText('Search by transaction number') as HTMLInputElement;
    fireEvent.change(box, { target: { value: '٢٠٠٠٠٠٠٠٠٠' } }); // 10 digits
    expect(box.value).toBe('2000000000');
    expect(calls.some((c) => c.url.searchParams.has('trxId'))).toBe(false);
    fireEvent.change(box, { target: { value: '٢٠٠٠٠٠٠٠٠٠١' } }); // 11 digits
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('trxId') === '20000000001')).toBe(true));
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
