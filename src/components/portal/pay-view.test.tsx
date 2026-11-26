import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { search } from '@/test/mocks';
import { on, renderPortal, stubApi } from '@/test/render';
import type { PaymentStatus, PortalInfo } from '@/lib/portal-types';
import { PayView } from './pay-view';

vi.mock('next/navigation', async () => {
  const { search: s } = await import('@/test/mocks');
  return { useSearchParams: () => s.current };
});
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
  useRouter: () => ({ push: vi.fn() }),
}));

const ID = '11111111-1111-4111-8111-111111111111';
const info: PortalInfo = { name: 'Shop', currency: 'SDG', acceptingPayments: true, payTo: { account: '1000 2000 3000 0001', title: 'Shop Internet Ltd' }, plans: [] };
const open: PaymentStatus = { id: ID, code: 'K7M2QX', amount: '1500.00', status: 'OPEN', expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
const payment = (over: Partial<PaymentStatus>) => on('GET', /\/payments\/.+\/status$/, { body: { ...open, ...over } });
const portal = on('GET', /^\/portal\/shop$/, { body: info });

beforeEach(() => {
  search.current = new URLSearchParams();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }));
});
afterEach(() => vi.useRealTimers());

describe('PayView', () => {
  it('shows what to pay, where, and the reference, then the form to send the receipt', async () => {
    stubApi(payment({}), portal);
    renderPortal(<PayView tenant="shop" id={ID} />);
    expect(await screen.findByText('Complete your payment')).toBeTruthy();
    expect(screen.getByText('1. Send ‏⁦1,500 SDG⁩ by Bankak'.replace('‏', ''))).toBeTruthy();
    expect(screen.getByText('1000 2000 3000 0001')).toBeTruthy();
    expect(screen.getByText('Shop Internet Ltd')).toBeTruthy();
    expect(screen.getByText('K7M2QX')).toBeTruthy();
    expect(screen.getByLabelText('Transaction number')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send receipt' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Copy/ })).toHaveLength(2);
  });

  it('copies the account without its spaces, as a bank app wants it', async () => {
    stubApi(payment({}), portal);
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    renderPortal(<PayView tenant="shop" id={ID} />);
    await screen.findByText('1000 2000 3000 0001');
    fireEvent.click(screen.getByRole('button', { name: 'Copy: To account' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('1000200030000001'));
  });

  it('tells the customer why the last receipt was turned down, and lets them send another', async () => {
    stubApi(payment({ rejectReason: 'Amount does not match' }), portal);
    renderPortal(<PayView tenant="shop" id={ID} />);
    expect(await screen.findByText('Your receipt was not accepted: Amount does not match. Please check it and send it again.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send receipt' })).toBeTruthy();
  });

  it('waits, and notices on its own when the receipt is approved', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let status: PaymentStatus = { ...open, status: 'AWAITING_REVIEW' };
    const { calls } = stubApi(on('GET', /\/status$/, () => ({ body: status })), portal);
    renderPortal(<PayView tenant="shop" id={ID} />);
    expect(await screen.findByText('We received your receipt')).toBeTruthy();
    expect(screen.queryByTestId('voucher-code')).toBeNull();
    const before = calls.filter((c) => c.url.pathname.endsWith('/status')).length;

    status = { ...open, status: 'PAID', voucher: { code: 'KM7TRX94' } };
    await act(async () => { await vi.advanceTimersByTimeAsync(5500); });
    expect((await screen.findByTestId('voucher-code')).textContent).toBe('KM7TRX94');
    expect(calls.filter((c) => c.url.pathname.endsWith('/status')).length).toBeGreaterThan(before);
    expect(screen.getByText('Payment confirmed')).toBeTruthy();
  });

  it('stops asking once the voucher is shown', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { calls } = stubApi(payment({ status: 'PAID', voucher: { code: 'KM7TRX94' } }), portal);
    renderPortal(<PayView tenant="shop" id={ID} />);
    await screen.findByTestId('voucher-code');
    const n = calls.filter((c) => c.url.pathname.endsWith('/status')).length;
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(calls.filter((c) => c.url.pathname.endsWith('/status')).length).toBe(n);
  });

  describe('the connect button', () => {
    const paid = payment({ status: 'PAID', voucher: { code: 'KM7TRX94' } });

    it('posts the code as username and password to the customer’s own router', async () => {
      search.current = new URLSearchParams({ login: 'http://192.168.88.1/login' });
      stubApi(paid, portal);
      const { container } = renderPortal(<PayView tenant="shop" id={ID} />);
      await screen.findByTestId('voucher-code');
      const form = container.querySelector('form')!;
      expect(form.getAttribute('action')).toBe('http://192.168.88.1/login');
      expect(form.getAttribute('method')).toBe('post');
      expect((form.querySelector('[name=username]') as HTMLInputElement).value).toBe('KM7TRX94');
      expect((form.querySelector('[name=password]') as HTMLInputElement).value).toBe('KM7TRX94');
      expect(screen.getByRole('button', { name: 'Connect now' })).toBeTruthy();
    });

    it.each(['https://evil.example/steal', 'http://8.8.8.8/login', 'javascript:alert(1)', 'http://user:pw@192.168.1.1/'])('is not offered for %s', async (login) => {
      search.current = new URLSearchParams({ login });
      stubApi(paid, portal);
      const { container } = renderPortal(<PayView tenant="shop" id={ID} />);
      await screen.findByTestId('voucher-code');
      expect(container.querySelector('form')).toBeNull();
    });

    it('is not shown without a login address, but the code and how to use it are', async () => {
      stubApi(paid, portal);
      const { container } = renderPortal(<PayView tenant="shop" id={ID} />);
      await screen.findByTestId('voucher-code');
      expect(container.querySelector('form')).toBeNull();
      expect(screen.getByText(/enter this code as both the username and the password/)).toBeTruthy();
    });
  });

  it('offers to start again when the time ran out', async () => {
    stubApi(payment({ status: 'EXPIRED' }), portal);
    renderPortal(<PayView tenant="shop" id={ID} />);
    expect(await screen.findByText('This payment has expired')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Back to plans' });
    expect(link.getAttribute('href')).toBe('/portal/shop');
  });

  it('keeps the hotspot details on the way back to the plans', async () => {
    search.current = new URLSearchParams({ mac: 'aa-bb-cc-11-22-33' });
    stubApi(payment({ status: 'CANCELLED' }), portal);
    renderPortal(<PayView tenant="shop" id={ID} />);
    expect((await screen.findByRole('link', { name: 'Back to plans' })).getAttribute('href')).toBe('/portal/shop?mac=AA%3ABB%3ACC%3A11%3A22%3A33');
  });

  it('says clearly when the payment does not exist, without a retry that cannot help', async () => {
    const { calls } = stubApi(on('GET', /\/status$/, { status: 404, body: { message: 'Payment not found' } }), portal);
    renderPortal(<PayView tenant="shop" id={ID} />);
    expect(await screen.findByText('Payment not found')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(calls.filter((c) => c.url.pathname.endsWith('/status'))).toHaveLength(1);
  });

  it('offers a retry when the server is down', async () => {
    let up = false;
    stubApi(on('GET', /\/status$/, () => (up ? { body: { ...open, status: 'EXPIRED' } } : { status: 503, body: { message: 'down' } })), portal);
    renderPortal(<PayView tenant="shop" id={ID} />);
    // The page tries again twice, with a growing pause, before it gives up.
    expect(await screen.findByText('The service is not available right now. Please try again in a moment.', {}, { timeout: 8000 })).toBeTruthy();
    up = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('This payment has expired')).toBeTruthy();
  });

  it('is in Arabic when the page is', async () => {
    stubApi(payment({ status: 'PAID', voucher: { code: 'KM7TRX94' } }), portal);
    renderPortal(<PayView tenant="shop" id={ID} />, 'ar');
    expect(await screen.findByText('تم تأكيد الدفع')).toBeTruthy();
    expect(screen.getByTestId('voucher-code').getAttribute('dir')).toBe('ltr');
  });
});
