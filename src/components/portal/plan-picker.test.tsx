import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { push, search } from '@/test/mocks';
import { on, renderPortal, stubApi } from '@/test/render';
import type { PortalInfo, PortalPlan } from '@/lib/portal-types';
import { PlanPicker } from './plan-picker';

vi.mock('next/navigation', async () => {
  const { search: s } = await import('@/test/mocks');
  return { useSearchParams: () => s.current };
});
vi.mock('@/i18n/navigation', async () => {
  const { push: p } = await import('@/test/mocks');
  return { Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>, useRouter: () => ({ push: p }) };
});

const plan = (over: Partial<PortalPlan>): PortalPlan => ({
  id: 'p1', code: 'DAY', name: 'Daily', price: '1500.00', validitySeconds: 86_400, uptimeSeconds: null, dataMiB: 1024, downKbps: 2048, upKbps: 512, simultaneousUse: 1, ...over,
});
const info = (plans: PortalPlan[], over: Partial<PortalInfo> = {}): PortalInfo => ({
  name: 'Shop', currency: 'SDG', acceptingPayments: true, payTo: { account: '1000 2000 3000 0001', title: 'Shop' }, plans, ...over,
});

beforeEach(() => {
  search.current = new URLSearchParams();
  push.mockClear();
});

describe('PlanPicker', () => {
  it('describes each plan in plain words', () => {
    renderPortal(<PlanPicker tenant="shop" info={info([
      plan({}),
      plan({ id: 'p2', name: 'Weekly', price: '8000.00', validitySeconds: 604_800, dataMiB: null, downKbps: 4096, simultaneousUse: 2 }),
      plan({ id: 'p3', name: 'Short', price: '500.00', validitySeconds: 21_600, uptimeSeconds: 7200, dataMiB: 300, downKbps: 512 }),
    ])} />);
    expect(screen.getByText('Daily')).toBeTruthy();
    expect(screen.getByText('Speed up to 2 Mbps')).toBeTruthy();
    expect(screen.getByText('1 GB of data')).toBeTruthy();
    expect(screen.getByText('Valid for 1 day from first use')).toBeTruthy();
    expect(screen.getByText('Unlimited data')).toBeTruthy();
    expect(screen.getByText('Valid for 7 days from first use')).toBeTruthy();
    expect(screen.getByText('2 devices at a time')).toBeTruthy();
    expect(screen.getByText('Speed up to 512 Kbps')).toBeTruthy();
    expect(screen.getByText('300 MB of data')).toBeTruthy();
    expect(screen.getByText('2 hours online')).toBeTruthy();
    expect(screen.getByText('Valid for 6 hours from first use')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Buy for/ })).toHaveLength(3);
  });

  it('uses Arabic plurals', () => {
    renderPortal(<PlanPicker tenant="shop" info={info([plan({ validitySeconds: 2 * 86_400, simultaneousUse: 2 }), plan({ id: 'p2', validitySeconds: 3 * 86_400 })])} />, 'ar');
    expect(screen.getByText('صالحة لمدة يومان من أول استخدام')).toBeTruthy();
    expect(screen.getByText('جهازان في الوقت نفسه')).toBeTruthy();
    expect(screen.getByText('صالحة لمدة 3 أيام من أول استخدام')).toBeTruthy();
  });

  it('says so, and offers nothing to buy, when the provider takes no online payments', () => {
    renderPortal(<PlanPicker tenant="shop" info={info([plan({})], { acceptingPayments: false })} />);
    expect(screen.getByText('This provider is not taking online payments yet. Please buy a voucher from a reseller.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says so when there are no plans', () => {
    renderPortal(<PlanPicker tenant="shop" info={info([])} />);
    expect(screen.getByText('No plans are available right now.')).toBeTruthy();
  });

  it('starts the purchase with where the customer connected from, then goes to the payment page keeping those details', async () => {
    search.current = new URLSearchParams({ mac: 'aa-bb-cc-11-22-33', ip: '192.168.88.20', nas: 'router-1', login: 'http://192.168.88.1/login' });
    const { calls } = stubApi(on('POST', /\/purchases$/, { status: 201, body: { id: 'abc-123', code: 'K7M2QX', amount: '1500.00', expiresAt: '2030-01-01T00:00:00Z', plan: plan({}) } }));
    renderPortal(<PlanPicker tenant="shop" info={info([plan({})])} />);
    fireEvent.click(screen.getByRole('button', { name: /Buy for/ }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const call = calls[0];
    expect(call.url.href).toBe('https://api.test/portal/shop/purchases');
    expect(JSON.parse(String(call.init?.body))).toEqual({ planId: 'p1', mac: 'AA:BB:CC:11:22:33', ip: '192.168.88.20', nasId: 'router-1' });
    expect(push).toHaveBeenCalledWith('/portal/shop/pay/abc-123?mac=AA%3ABB%3ACC%3A11%3A22%3A33&ip=192.168.88.20&nas=router-1&login=http%3A%2F%2F192.168.88.1%2Flogin');
  });

  it('goes straight to the payment page when there are no hotspot details', async () => {
    stubApi(on('POST', /\/purchases$/, { status: 201, body: { id: 'abc-123', code: 'X', amount: '1500.00', expiresAt: '2030-01-01T00:00:00Z', plan: plan({}) } }));
    renderPortal(<PlanPicker tenant="shop" info={info([plan({})])} />);
    fireEvent.click(screen.getByRole('button', { name: /Buy for/ }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/portal/shop/pay/abc-123'));
  });

  it('blocks a second purchase while one is starting, and shows the button as busy', async () => {
    let release: (r: Response) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => { release = r; })));
    renderPortal(<PlanPicker tenant="shop" info={info([plan({}), plan({ id: 'p2', name: 'Other' })])} />);
    fireEvent.click(screen.getAllByRole('button', { name: /Buy for/ })[0]);
    expect(await screen.findByRole('button', { name: 'Please wait…' })).toBeTruthy();
    expect(screen.getAllByRole('button').every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    release(new Response(JSON.stringify({ id: 'x', plan: plan({}) }), { status: 201 }));
  });

  it.each([
    [409, 'This provider is not accepting payments yet', 'This provider is not taking online payments yet.'],
    [404, 'Plan not found', 'We could not find that.'],
    [429, 'ThrottlerException', 'Too many attempts. Please wait a minute and try again.'],
    [500, 'boom', 'The service is not available right now. Please try again in a moment.'],
  ])('shows a clear message when the API answers %i, and stays on the plans', async (status, message, shown) => {
    stubApi(on('POST', /\/purchases$/, { status, body: { message } }));
    renderPortal(<PlanPicker tenant="shop" info={info([plan({})])} />);
    fireEvent.click(screen.getByRole('button', { name: /Buy for/ }));
    expect(await screen.findByText(shown)).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
    expect((screen.getByRole('button', { name: /Buy for/ }) as HTMLButtonElement).disabled).toBe(false);
  });
});
