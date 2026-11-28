import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { on, stubApi } from '@/test/render';
import { renderScreen, SUPER } from '@/test/admin';
import type { LiveSession, NasDevice, Plan, Reseller, Tenant, Transaction } from '@/lib/admin-types';
import { DevicesScreen } from './devices';
import { LedgerScreen } from './ledger';
import { PlansScreen } from './plans';
import { ResellersScreen } from './resellers';
import { SessionsScreen } from './sessions';
import { TenantsScreen } from './tenants';

const plan: Plan = { id: 'p1', tenantId: 't1', code: 'DAY', name: 'Daily', price: '1500.00', validitySeconds: 86_400, uptimeSeconds: null, dataMiB: 1024, downKbps: 2048, upKbps: 512, simultaneousUse: 1, macBind: false, idleTimeout: null, interimInterval: 300, isActive: true };
const reseller: Reseller = { id: 'r1', tenantId: 't1', parentId: null, name: 'Corner Shop', phone: null, balance: '5000.00', creditLimit: '1000.00', available: '6000.00', discountPct: '10.00', isActive: true };
const session: LiveSession = { id: '77', voucher: 'AB12CD34', planCode: 'DAY', device: { address: '10.8.0.2', name: 'router-1' }, startedAt: '2026-11-27T10:00:00Z', lastUpdateAt: null, stoppedAt: null, seconds: 5400, inputOctets: 1024 ** 2 * 5, outputOctets: 1024 ** 3 * 2, ip: '192.168.88.20', mac: 'AA:BB:CC:11:22:33', terminateCause: null };

describe('live sessions', () => {
  const open = (items: LiveSession[]) => on('GET', /\/api\/v1\/sessions$/, { body: { items, nextCursor: null } });
  it('lists who is online with router, time and traffic', async () => {
    stubApi(open([session]));
    renderScreen(<SessionsScreen />);
    expect(await screen.findByText('AB12CD34')).toBeTruthy();
    expect(screen.getByText('router-1')).toBeTruthy();
    expect(screen.getByText('1:30')).toBeTruthy();
    expect(screen.getByText('2 GB')).toBeTruthy();
    expect(screen.getByText('5 MB')).toBeTruthy();
  });
  it('disconnects after confirmation', async () => {
    const { calls } = stubApi(open([session]), on('POST', /sessions\/77\/disconnect$/, { status: 201, body: { commandId: 'c1', status: 'PENDING' } }));
    renderScreen(<SessionsScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Disconnect' }));
    expect(await screen.findByText('Disconnect sent. It can take a few seconds.')).toBeTruthy();
    expect(calls.some((c) => c.url.pathname === '/api/v1/sessions/77/disconnect' && c.init?.method === 'POST')).toBe(true);
  });
  it('explains a refused disconnect', async () => {
    stubApi(open([session]), on('POST', /disconnect$/, { status: 409, body: { statusCode: 409, message: 'A disconnect for this session is already queued', code: 'SESSION_ALREADY_QUEUED' } }));
    renderScreen(<SessionsScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Disconnect' }));
    expect(await screen.findByText('A disconnect for this session is already waiting, or its router is not registered.')).toBeTruthy();
    expect(screen.queryByText('A disconnect for this session is already queued')).toBeNull(); // the API's English text is never shown
  });
  it('has empty states and no disconnect for finished sessions', async () => {
    const { calls } = stubApi(on('GET', /sessions$/, (url) => ({ body: { items: url.searchParams.get('state') === 'closed' ? [{ ...session, stoppedAt: '2026-11-27T11:00:00Z' }] : [], nextCursor: null } })));
    renderScreen(<SessionsScreen />);
    expect(await screen.findByText('Nobody is online right now.')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Finished' }));
    expect(await screen.findByText('AB12CD34')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Disconnect' })).toBeNull();
    expect(calls.some((c) => c.url.searchParams.get('state') === 'closed')).toBe(true);
  });
  it('shows an error state', async () => {
    stubApi(on('GET', /sessions$/, { status: 0 as number, body: null }));
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    renderScreen(<SessionsScreen />);
    expect(await screen.findByText('Could not reach the server. Check your connection and try again.')).toBeTruthy();
  });
});

describe('plans', () => {
  it('lists plans in plain words', async () => {
    stubApi(on('GET', /plans$/, { body: [plan, { ...plan, id: 'p2', code: 'OLD', name: 'Old', isActive: false }] }));
    renderScreen(<PlansScreen />);
    expect(await screen.findByText('Daily')).toBeTruthy();
    expect(screen.getAllByText('1 day · 2 Mbps · 1 GB · 1 device')).toHaveLength(2);
    expect(screen.getByText('Not for sale')).toBeTruthy();
  });
  it('creates a plan from Arabic-digit input', async () => {
    const { calls } = stubApi(on('GET', /plans$/, { body: [] }), on('POST', /plans$/, { status: 201, body: plan }));
    renderScreen(<PlansScreen />, { tenantId: undefined });
    expect(await screen.findByText('No plans yet')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'New plan' })[0]);
    const d = screen.getByRole('dialog');
    fireEvent.change(within(d).getByLabelText('Plan code'), { target: { value: 'WEEK' } });
    fireEvent.change(within(d).getByLabelText('Name'), { target: { value: 'أسبوعي' } });
    fireEvent.change(within(d).getByLabelText('Price'), { target: { value: '٨٠٠٠' } });
    fireEvent.change(within(d).getByLabelText('Valid for'), { target: { value: '٧' } });
    fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init?.method === 'POST')!.init?.body))).toMatchObject({ code: 'WEEK', name: 'أسبوعي', price: '8000', validitySeconds: 604_800, dataMiB: null, downKbps: 2000, upKbps: 1000 });
  });
  it('marks invalid fields and does not call the API', async () => {
    const { calls } = stubApi(on('GET', /plans$/, { body: [] }));
    renderScreen(<PlansScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'New plan' }))[0]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));
    expect((await screen.findAllByText('Check this value.')).length).toBeGreaterThan(1);
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
  });
  it('edits a plan without sending its code', async () => {
    const { calls } = stubApi(on('GET', /plans$/, { body: [plan] }), on('PATCH', /plans\/p1$/, { body: plan }));
    renderScreen(<PlansScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const d = screen.getByRole('dialog');
    expect((within(d).getByLabelText('Plan code') as HTMLInputElement).disabled).toBe(true);
    fireEvent.change(within(d).getByLabelText('Price'), { target: { value: '2000' } });
    fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    const body = JSON.parse(String(calls.find((c) => c.init?.method === 'PATCH')!.init?.body));
    expect(body).toMatchObject({ price: '2000', validitySeconds: 86_400 });
    expect(body).not.toHaveProperty('code');
  });
});

describe('providers', () => {
  const tenant: Tenant = { id: 't1', slug: 'shop', name: 'Shop', currency: 'SDG', status: 'ACTIVE', createdAt: '2026-11-01T00:00:00Z' };
  it('lists providers and creates one with its first admin', async () => {
    const { calls } = stubApi(on('GET', /tenants$/, { body: [tenant] }), on('POST', /tenants$/, { status: 201, body: tenant }));
    renderScreen(<TenantsScreen />, { user: SUPER });
    expect(await screen.findByText('Shop')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'New provider' }));
    const d = screen.getByRole('dialog');
    const submit = within(d).getByRole('button', { name: 'New provider' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(within(d).getByLabelText('Name'), { target: { value: 'Nile Net' } });
    fireEvent.change(within(d).getByLabelText('Portal address'), { target: { value: 'Nile Net!' } });
    fireEvent.change(within(d).getByLabelText('Admin email'), { target: { value: 'boss@nile.test' } });
    fireEvent.change(within(d).getByLabelText('Admin password'), { target: { value: 'short' } });
    expect(submit.disabled).toBe(true);
    fireEvent.change(within(d).getByLabelText('Admin password'), { target: { value: 'a long enough password' } });
    expect((within(d).getByLabelText('Portal address') as HTMLInputElement).value).toBe('nile-net');
    fireEvent.click(submit);
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init?.method === 'POST')!.init?.body))).toEqual({ slug: 'nile-net', name: 'Nile Net', currency: 'SDG', admin: { email: 'boss@nile.test', password: 'a long enough password' } });
  });
  it('suspends only after confirmation', async () => {
    const { calls } = stubApi(on('GET', /tenants$/, { body: [tenant] }), on('PATCH', /tenants\/t1$/, { body: { ...tenant, status: 'SUSPENDED' } }));
    renderScreen(<TenantsScreen />, { user: SUPER });
    fireEvent.click(await screen.findByRole('button', { name: 'Suspend' }));
    expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(false);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Suspend' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init?.method === 'PATCH')!.init?.body))).toEqual({ status: 'SUSPENDED' });
  });
  it('is not for a provider admin, and does not even ask the API', () => {
    const { calls } = stubApi();
    renderScreen(<TenantsScreen />);
    expect(screen.getByText('This page is for platform operators only.')).toBeTruthy();
    expect(calls).toHaveLength(0);
  });
});

describe('resellers', () => {
  it('shows balances and adjusts a wallet with an idempotency key that survives a retry', async () => {
    let attempts = 0;
    const { calls } = stubApi(on('GET', /resellers$/, { body: [reseller] }), on('POST', /adjustments$/, () => (++attempts === 1 ? { status: 503, body: { message: 'x' } } : { status: 201, body: { id: 'tx' } })));
    renderScreen(<ResellersScreen />);
    expect(await screen.findByText('Corner Shop')).toBeTruthy();
    expect(screen.getAllByText(/5,000 SDG/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Adjust wallet' }));
    const d = screen.getByRole('dialog');
    fireEvent.click(within(d).getByRole('radio', { name: 'Take money' }));
    fireEvent.change(within(d).getByLabelText('Amount'), { target: { value: '٢٥٠' } });
    fireEvent.change(within(d).getByLabelText('Reason'), { target: { value: 'Cash returned' } });
    fireEvent.click(within(d).getByRole('button', { name: 'Adjust wallet' }));
    expect(within(d).getByText(/Take money.*250 SDG/)).toBeTruthy(); // asks again before moving money
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
    fireEvent.click(within(d).getByRole('button', { name: 'Confirm' }));
    expect(await within(d).findByText('The service is not available right now. Please try again in a moment.')).toBeTruthy();
    fireEvent.click(within(d).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(calls.filter((c) => c.init?.method === 'POST')).toHaveLength(2));
    const posts = calls.filter((c) => c.init?.method === 'POST');
    const key = (c: (typeof posts)[number]) => (c.init?.headers as Record<string, string>)['idempotency-key'];
    expect(key(posts[0])).toBeTruthy();
    expect(key(posts[1])).toBe(key(posts[0]));
    expect(JSON.parse(String(posts[0].init?.body))).toEqual({ amount: '-250', reason: 'Cash returned' });
  });
  it('creates a reseller with a login', async () => {
    const { calls } = stubApi(on('GET', /resellers$/, { body: [] }), on('POST', /resellers$/, { status: 201, body: reseller }));
    renderScreen(<ResellersScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'New reseller' }))[0]);
    const d = screen.getByRole('dialog');
    fireEvent.change(within(d).getByLabelText('Name'), { target: { value: 'Corner Shop' } });
    fireEvent.change(within(d).getByLabelText('Discount'), { target: { value: '١٠' } });
    fireEvent.change(within(d).getByLabelText('Login email'), { target: { value: 'shop@x.test' } });
    fireEvent.change(within(d).getByLabelText('Login password'), { target: { value: 'twelve chars!!' } });
    fireEvent.click(within(d).getByRole('button', { name: 'New reseller' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init?.method === 'POST')!.init?.body))).toMatchObject({ name: 'Corner Shop', creditLimit: '0', discountPct: '10', user: { email: 'shop@x.test' } });
  });
  it('has an empty state', async () => {
    stubApi(on('GET', /resellers$/, { body: [] }));
    renderScreen(<ResellersScreen />);
    expect(await screen.findByText('No resellers yet')).toBeTruthy();
  });
});

describe('ledger', () => {
  const sale: Transaction = { id: 'tx1', type: 'VOUCHER_SALE', status: 'SUCCEEDED', amount: '-1350.00', balanceAfter: '3650.00', resellerId: 'r1', batchId: 'b', meta: { planCode: 'DAY', quantity: 1 }, createdAt: '2026-11-27T10:00:00Z' };
  it('lists movements with the reseller and refunds a sale after confirmation', async () => {
    const { calls } = stubApi(on('GET', /resellers$/, { body: [reseller] }), on('GET', /transactions$/, { body: { items: [sale], nextCursor: null } }), on('POST', /sales\/tx1\/refund$/, { status: 201, body: { id: 'rf' } }));
    renderScreen(<LedgerScreen />);
    expect((await screen.findAllByText(/Corner Shop/)).length).toBeGreaterThan(1);
    expect(screen.getByText(/-1,350 SDG/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Refund' }));
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Refund' }));
    await waitFor(() => expect(calls.some((c) => c.url.pathname === '/api/v1/sales/tx1/refund')).toBe(true));
  });
  it('says when a refund is refused because vouchers were used', async () => {
    stubApi(on('GET', /resellers$/, { body: [reseller] }), on('GET', /transactions$/, { body: { items: [sale], nextCursor: null } }), on('POST', /refund$/, { status: 409, body: { statusCode: 409, message: 'Some of these vouchers are already in use; they cannot be refunded', code: 'REFUND_VOUCHERS_IN_USE' } }));
    renderScreen(<LedgerScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Refund' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Refund' }));
    expect(await screen.findByText('Some of these vouchers were already used, so the sale cannot be refunded.')).toBeTruthy();
  });
  it('has an empty state', async () => {
    stubApi(on('GET', /resellers$/, { body: [] }), on('GET', /transactions$/, { body: { items: [], nextCursor: null } }));
    renderScreen(<LedgerScreen />);
    expect(await screen.findByText('No movements yet.')).toBeTruthy();
  });
});

describe('devices', () => {
  const dev = (over: Partial<NasDevice>): NasDevice => ({ id: 1, tenantId: 't1', shortname: 'router-1', tunnelIp: '10.8.0.2', wgPublicKey: 'k', description: 'Main tower', apiUser: null, hasApiPassword: false, apiPort: 8729, lastSeenAt: new Date().toISOString(), isActive: true, ...over });
  it('shows which devices are active and which are silent', async () => {
    stubApi(on('GET', /nas$/, { body: [dev({}), dev({ id: 2, shortname: 'router-2', lastSeenAt: '2020-01-01T00:00:00Z' }), dev({ id: 3, shortname: 'router-3', lastSeenAt: null, isActive: false })] }));
    renderScreen(<DevicesScreen />);
    expect(await screen.findByText('router-1')).toBeTruthy();
    expect(screen.getAllByText('Silent')).toHaveLength(2);
    expect(screen.getByText('Active')).toBeTruthy();
    expect(screen.getByText('Disabled')).toBeTruthy();
    expect(screen.getByText(/Never/)).toBeTruthy();
  });
  it('has empty and error states', async () => {
    stubApi(on('GET', /nas$/, { body: [] }));
    renderScreen(<DevicesScreen />);
    expect(await screen.findByText('No devices yet')).toBeTruthy();
  });
  it('shows an error with a retry', async () => {
    stubApi(on('GET', /nas$/, { status: 500, body: { message: 'x' } }));
    renderScreen(<DevicesScreen />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
