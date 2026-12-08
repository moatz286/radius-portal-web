import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { on, stubApi } from '@/test/render';
import { ADMIN, RESELLER, renderScreen, SUPER } from '@/test/admin';
import * as csv from '@/lib/csv';
import { DashboardScreen } from './dashboard';
import { ReportsScreen } from './reports';
import { SettingsScreen } from './settings';
import { Shell, ADMIN_NAV, POS_NAV } from './shell';

describe('overview', () => {
  it('shows today, who is online, receipts waiting and vouchers by state', async () => {
    stubApi(on('GET', /reports\/summary$/, { body: { vouchersByStatus: { UNUSED: 120, ACTIVE: 7 }, sessionsOnline: 9, receiptsAwaitingReview: 3, today: { day: '2026-11-27', count: 12, revenue: '18000.00' } } }));
    renderScreen(<DashboardScreen />, { user: SUPER, tenantId: 't1' });
    expect(await screen.findByText(/18,000 SDG/)).toBeTruthy();
    expect(screen.getByText('120')).toBeTruthy();
    expect(screen.getByText('9')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Receipts to review/ }).getAttribute('href')).toBe('/payments');
    expect(screen.getByText('Unused')).toBeTruthy();
  });
  it('has loading and error states', async () => {
    stubApi(on('GET', /summary$/, { status: 500, body: {} }));
    renderScreen(<DashboardScreen />);
    expect(screen.getByRole('status')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });
  it('asks the platform operator to choose a provider, and then loads that provider', async () => {
    const { calls } = stubApi(on('GET', /summary$/, { body: { vouchersByStatus: {}, sessionsOnline: 0, receiptsAwaitingReview: 0, today: { day: 'x', count: 0, revenue: '0.00' } } }));
    renderScreen(<DashboardScreen />, { user: SUPER, tenantId: 'tenant-9' });
    await screen.findByText('Today\'s takings');
    expect(calls[0].url.searchParams.get('tenantId')).toBe('tenant-9');
  });
});

describe('reports', () => {
  const sales = { from: '2026-11-01', to: '2026-11-27', total: '30000.00', count: 20, days: [{ day: '2026-11-26', count: 8, revenue: '12000.00' }, { day: '2026-11-27', count: 12, revenue: '18000.00' }] };
  const usage = { from: '2026-11-01', to: '2026-11-27', days: [{ day: '2026-11-27', sessions: 40, seconds: 7200, inputOctets: 1024 ** 2 * 300, outputOctets: 1024 ** 3 * 3 }] };
const top = { from: '2026-11-01', to: '2026-11-27', sort: 'bytes', items: [{ rank: 1, subscriberId: 's1', username: 'heavy.user', fullName: 'Heavy User', planCode: 'P1', sessions: 4, seconds: 3600, inputOctets: 1024 ** 2, outputOctets: 1024 ** 3 * 7, totalBytes: 1 }] };
  const noDist = on('GET', /reports\/distributors$/, { body: { from: '2026-11-01', to: '2026-11-27', items: [], totals: { sales: 0, netRetail: '0.00', netCost: '0.00', margin: '0.00', topUps: '0.00', balance: '0.00' } } });
  const noTop = on('GET', /reports\/subscribers\/top-usage$/, { body: { ...top, items: [] } });
  it('shows sales and usage and exports each as CSV', async () => {
    const download = vi.spyOn(csv, 'downloadText').mockImplementation(() => undefined);
    const { calls } = stubApi(on('GET', /reports\/sales$/, { body: sales }), on('GET', /reports\/usage$/, { body: usage }), on('GET', /reports\/subscribers\/top-usage$/, { body: top }), noDist);
    renderScreen(<ReportsScreen />);
    expect(await screen.findByText('Heavy User')).toBeTruthy();
    expect(await screen.findByText(/30,000 SDG/)).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Takings per day' })).toBeTruthy();
    expect(await screen.findByText('2:00')).toBeTruthy();
    expect(screen.getByText('3 GB')).toBeTruthy();
    expect(calls[0].url.searchParams.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const exportButtons = screen.getAllByRole('button', { name: 'Export CSV' });
    fireEvent.click(exportButtons[0]);
    expect(download.mock.calls[0][1]).toContain('2026-11-26,8,12000.00');
  });
  it('shows each distributor\'s margin and the totals', async () => {
    const row = { resellerId: 'r1', name: 'Hassan Cards', isActive: true, discountPct: '10.00', sales: 5, retailTotal: '5000.00', walletCost: '4500.00', refunds: 0, netRetail: '5000.00', netCost: '4500.00', margin: '500.00', topUps: '10000.00', adjustments: '0.00', balance: '7500.00', creditLimit: '0.00' };
    stubApi(on('GET', /reports\/distributors$/, { body: { from: '2026-11-01', to: '2026-11-27', items: [row], totals: { sales: 5, netRetail: '5000.00', netCost: '4500.00', margin: '500.00', topUps: '10000.00', balance: '7500.00' } } }), on('GET', /reports\/sales$/, { body: { ...sales, days: [] } }), on('GET', /reports\/usage$/, { body: { ...usage, days: [] } }), noTop);
    renderScreen(<ReportsScreen />);
    expect(await screen.findByText('Hassan Cards')).toBeTruthy();
    expect(screen.getAllByText(/500 SDG/).length).toBeGreaterThan(1); // the row's margin and the total's
  });
  it('has empty states', async () => {
    stubApi(on('GET', /reports\/sales$/, { body: { ...sales, days: [], total: '0.00', count: 0 } }), on('GET', /reports\/usage$/, { body: { ...usage, days: [] } }), noTop, noDist);
    renderScreen(<ReportsScreen />);
    expect(await screen.findByText('No usage to rank in this period.')).toBeTruthy();
    expect(await screen.findByText('No sales in this period.')).toBeTruthy();
    expect(await screen.findByText('No usage in this period.')).toBeTruthy();
  });
  it('refuses a backwards range without calling the API again', async () => {
    const { calls } = stubApi(noTop, on('GET', /reports\/distributors$/, { body: { items: [], totals: {} } }), on('GET', /reports\//, { body: { ...sales, days: [] } }));
    renderScreen(<ReportsScreen />);
    await screen.findByText('No sales in this period.');
    const before = calls.length;
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2999-01-01' } });
    expect(await screen.findByText(/Choose a start day before the end day/)).toBeTruthy();
    expect(calls.length).toBe(before);
  });
  it('shows an error state per report', async () => {
    stubApi(on('GET', /reports\/sales$/, { status: 500, body: {} }), on('GET', /reports\/usage$/, { body: { ...usage, days: [] } }), noTop, noDist);
    renderScreen(<ReportsScreen />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('overview for a provider', () => {
  it('does not offer a provider the receipts to review: the platform owner reviews payments', async () => {
    stubApi(on('GET', /reports\/summary$/, { body: { vouchersByStatus: {}, sessionsOnline: 1, receiptsAwaitingReview: 3, today: { day: '2026-11-27', count: 0, revenue: '0.00' } } }));
    renderScreen(<DashboardScreen />);
    expect(await screen.findByText('Online now')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Receipts to review/ })).toBeNull();
  });
});

describe('settings', () => {
  it('saves the Bankak account in Western digits and the payment window', async () => {
    const { calls } = stubApi(
      on('GET', /payments\/settings$/, { body: { toAccount: '1113022339320001', accountTitle: 'Shop', autoSettleExactMatches: false, referenceTtlMinutes: 60 } }),
      on('GET', /\/users$/, { body: [{ id: 'u1', email: 'admin@shop.test', role: 'TENANT_ADMIN', tenantId: 't1', resellerId: null, locale: 'ar', isActive: true, lastLoginAt: null }] }),
      on('PUT', /payments\/settings$/, { body: {} }),
    );
    renderScreen(<SettingsScreen />, { user: SUPER, tenantId: 't1' });
    const account = (await screen.findByLabelText('Receiving account')) as HTMLInputElement;
    expect(account.value).toBe('1113 0223 3932 0001');
    fireEvent.change(account, { target: { value: '١١١٣ ٠٢٢٣ ٣٩٣٢ ٠٠٠٢' } });
    fireEvent.change(screen.getByLabelText('Payment window (minutes)'), { target: { value: '١٢٠' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Approve exact matches automatically/ }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0]);
    expect(await screen.findByText('Saved.')).toBeTruthy();
    const put = calls.find((c) => c.init?.method === 'PUT')!;
    expect(JSON.parse(String(put.init?.body))).toEqual({ tenantId: 't1', toAccount: '1113 0223 3932 0002', accountTitle: 'Shop', autoSettleExactMatches: true, referenceTtlMinutes: 120 });
    expect(await screen.findByText('admin@shop.test')).toBeTruthy();
  });
  it('changes the password only with a long enough new one', async () => {
    const { calls } = stubApi(on('GET', /settings$/, { body: {} }), on('GET', /users$/, { body: [] }), on('POST', /change-password$/, { status: 204 }));
    renderScreen(<SettingsScreen />);
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'old password!!' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'short' } });
    const saves = screen.getAllByRole('button', { name: 'Save' });
    expect((saves.at(-1) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'a much longer one' } });
    fireEvent.click(saves.at(-1)!);
    expect(await screen.findByText('Your password was changed.')).toBeTruthy();
    expect(JSON.parse(String(calls.find((c) => c.init?.method === 'POST')!.init?.body))).toEqual({ currentPassword: 'old password!!', newPassword: 'a much longer one' });
  });
  it('shows an error state when settings cannot load', async () => {
    stubApi(on('GET', /settings$/, { status: 500, body: {} }), on('GET', /users$/, { body: [] }));
    renderScreen(<SettingsScreen />, { user: SUPER, tenantId: 't1' });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });
  it('shows a provider admin only the subscriber policies and their password; the rest is for the platform owner', async () => {
    stubApi(on('GET', /settings$/, { body: {} }), on('GET', /users$/, { body: [] }));
    renderScreen(<SettingsScreen />);
    expect(await screen.findByText('Subscriber policies')).toBeTruthy();
    expect(screen.getByLabelText('Current password')).toBeTruthy();
    for (const hidden of [/Receiving account/, /Customer app/, /Reminders/, /Staff roles/]) expect(screen.queryByText(hidden)).toBeNull();
    expect(screen.queryByLabelText('Receiving account')).toBeNull();
  });
});

describe('the menu', () => {
  const links = () => within(screen.getByRole('navigation')).getAllByRole('link').map((a) => a.getAttribute('href'));
  it('hides the pages a provider admin cannot use', () => {
    stubApi();
    renderScreen(<Shell nav={ADMIN_NAV} namespace="Admin.nav">x</Shell>, { user: ADMIN });
    expect(links()).toContain('/vouchers');
    expect(links()).not.toContain('/tenants');
  });
  it('lets a provider admin reach the till and everyone\'s shifts, and the till has a way back to the office', () => {
    stubApi();
    renderScreen(<Shell nav={ADMIN_NAV} namespace="Admin.nav">x</Shell>, { user: ADMIN });
    expect(links()).toEqual(expect.arrayContaining(['/pos/sell', '/shifts']));
    document.body.innerHTML = '';
    renderScreen(<Shell nav={POS_NAV} namespace="Pos.nav">x</Shell>, { user: ADMIN });
    expect(links()).toEqual(expect.arrayContaining(['/pos/sell', '/pos/shift', '/pos/printers', '/dashboard']));
    expect(links()).not.toContain('/pos/wallet'); // an admin has no wallet
  });
  it('gives a platform operator the till but no shifts of their own', () => {
    stubApi(on('GET', /tenants$/, { body: [] }));
    renderScreen(<Shell nav={POS_NAV} namespace="Pos.nav">x</Shell>, { user: SUPER });
    expect(links()).toEqual(expect.arrayContaining(['/pos/sell', '/pos/printers']));
    expect(links()).not.toContain('/pos/shift');
  });
  it('shows providers to the platform operator', () => {
    stubApi(on('GET', /tenants$/, { body: [] }));
    renderScreen(<Shell nav={ADMIN_NAV} namespace="Admin.nav">x</Shell>, { user: SUPER });
    expect(links()).toContain('/tenants');
  });
  it('gives a cashier only the point-of-sale pages, in Arabic', () => {
    stubApi();
    renderScreen(<Shell nav={POS_NAV} namespace="Pos.nav">x</Shell>, { user: RESELLER, locale: 'ar' });
    expect(links().slice(0, 4)).toEqual(['/pos/sell', '/pos/shift', '/pos/wallet', '/pos/printers']); // then the language switch
    expect(screen.getByText('ورديتي')).toBeTruthy();
  });
  it('signs out through this site and returns to sign-in', async () => {
    const { calls } = stubApi(on('POST', /api\/auth\/logout$/, { status: 204 }));
    renderScreen(<Shell nav={ADMIN_NAV} namespace="Admin.nav">x</Shell>);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(calls.some((c) => c.url.pathname === '/api/auth/logout')).toBe(true));
  });
});
