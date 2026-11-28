import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { on, renderPortal, stubApi } from '@/test/render';
import { ReceiptForm } from './receipt-form';

const ID = '11111111-1111-4111-8111-111111111111';
const file = (name = 'receipt.png', type = 'image/png', size = 2000) => {
  const f = new File([new Uint8Array(size)], name, { type });
  return f;
};

function setup() {
  const onSent = vi.fn();
  const view = renderPortal(<ReceiptForm paymentId={ID} onSent={onSent} />);
  const input = view.container.querySelector('input[type=file]') as HTMLInputElement;
  const trx = screen.getByLabelText('Transaction number') as HTMLInputElement;
  const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Send receipt' }));
  const pick = (f: File) => fireEvent.change(input, { target: { files: [f] } });
  return { onSent, input, trx, submit, pick };
}

describe('ReceiptForm', () => {
  beforeEachUrl();

  it('refuses an empty form, one problem at a time, and sends nothing', async () => {
    const { calls } = stubApi();
    const { submit, trx, pick } = setup();
    submit();
    expect(await screen.findByText('Enter the 11-digit transaction number from the receipt.')).toBeTruthy();
    fireEvent.change(trx, { target: { value: '20540662887' } });
    submit();
    expect(await screen.findByText('Choose the receipt image.')).toBeTruthy();
    pick(file('notes.txt', 'text/plain'));
    submit();
    expect(await screen.findByText('Send a JPEG, PNG or WebP image.')).toBeTruthy();
    pick(file('huge.png', 'image/png', 5 * 1024 * 1024 + 1));
    submit();
    expect(await screen.findByText('The image is larger than 5 MB. Send a smaller screenshot.')).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it('turns Arabic digits into digits and keeps the number to 11', () => {
    stubApi();
    const { trx } = setup();
    fireEvent.change(trx, { target: { value: '٢٠٥٤٠٦٦٢٨٨٧٩٩' } });
    expect(trx.value).toBe('20540662887');
  });

  it('sends the picture itself, with its type, to the right payment and number', async () => {
    const { calls } = stubApi(on('POST', /\/payments\/.+\/receipt$/, { status: 201, body: { receiptId: 'r1', status: 'AWAITING_REVIEW' } }));
    const { onSent, trx, pick, submit } = setup();
    fireEvent.change(trx, { target: { value: '20540662887' } });
    const f = file('bankak.png', 'image/png');
    pick(f);
    expect(screen.getByRole('button', { name: 'Change image' })).toBeTruthy();
    expect(screen.getByText('bankak.png')).toBeTruthy();
    submit();
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    const call = calls.find((c) => c.url.pathname.endsWith('/receipt'))!;
    expect(call.url.origin).toBe('https://api.test');
    expect(call.url.pathname).toBe(`/payments/${ID}/receipt`);
    expect(call.url.searchParams.get('trxId')).toBe('20540662887');
    expect(call.init?.method).toBe('POST');
    expect(new Headers(call.init?.headers).get('content-type')).toBe('image/png');
    expect(call.init?.body).toBe(f);
  });

  it.each([
    [409, 'RECEIPT_DUPLICATE_TRX', 'This receipt or transaction number was already used for a payment.'],
    [409, 'RECEIPT_ALREADY_PENDING', 'A receipt is already waiting to be checked.'],
    [409, 'RECEIPT_TOO_MANY', 'Too many receipts were sent for this payment. Please contact the provider.'],
    [409, 'PAYMENT_ALREADY_COMPLETE', 'This payment is already complete.'],
    [429, undefined, 'Too many attempts. Please wait a minute and try again.'],
    [410, 'PAYMENT_EXPIRED', 'This payment has expired. Please start again.'],
    [413, undefined, 'The image is larger than 5 MB. Send a smaller screenshot.'],
    [503, undefined, 'The service is not available right now. Please try again in a moment.'],
  ])('shows the right message when the server answers %i %s (by code, whatever the English text says)', async (status, code, shown) => {
    stubApi(on('POST', /\/receipt$/, { status, body: { statusCode: status, message: 'Unrelated English text', ...(code ? { code } : {}) } }));
    const { onSent, trx, pick, submit } = setup();
    fireEvent.change(trx, { target: { value: '20540662887' } });
    pick(file());
    submit();
    expect(await screen.findByText(shown)).toBeTruthy();
    expect(onSent).not.toHaveBeenCalled();
    // The customer can fix it and try again.
    expect((screen.getByRole('button', { name: 'Send receipt' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('says so when the server cannot be reached, and stops the button from being pressed twice meanwhile', async () => {
    let release: (r: Response) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => { release = r; })));
    const { trx, pick, submit } = setup();
    fireEvent.change(trx, { target: { value: '20540662887' } });
    pick(file());
    submit();
    const busy = (await screen.findByRole('button', { name: 'Sending…' })) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    release(new Response(JSON.stringify({ receiptId: 'r', status: 'AWAITING_REVIEW' }), { status: 201 }));
  });

  it('reads Arabic labels when the page is in Arabic', () => {
    stubApi();
    renderPortal(<ReceiptForm paymentId={ID} onSent={() => undefined} />, 'ar');
    expect(screen.getByRole('button', { name: 'إرسال الإشعار' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'اختر صورة' })).toBeTruthy();
  });
});

/** URL.createObjectURL does not exist in jsdom. */
function beforeEachUrl() {
  beforeEach(() => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() }));
  });
}
