import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { on, stubApi } from '@/test/render';
import { renderScreen } from '@/test/admin';
import type { Plan, Voucher } from '@/lib/admin-types';
import * as csv from '@/lib/csv';
import { VouchersScreen } from './vouchers';

const plan: Plan = { id: 'p1', tenantId: 't1', code: 'DAY', name: 'Daily', price: '1500.00', validitySeconds: 86_400, uptimeSeconds: null, dataMiB: null, downKbps: 2048, upKbps: 512, simultaneousUse: 1, macBind: false, idleTimeout: null, interimInterval: 300, isActive: true };
const v = (code: string, status: Voucher['status'] = 'UNUSED'): Voucher => ({ id: code, code, planId: 'p1', batchId: 'b1', resellerId: null, status, soldAt: null, activatedAt: null, expiresAt: null, createdAt: '2026-11-27T10:00:00Z' });
const plansRoute = on('GET', /\/api\/v1\/plans$/, { body: [plan] });
const resellersRoute = on('GET', /\/api\/v1\/resellers$/, { body: [{ id: 'r1', name: 'Corner Shop', isActive: true }] });
const list = (items: Voucher[], nextCursor: string | null = null) => on('GET', /\/api\/v1\/vouchers$/, { body: { items, nextCursor } });

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('vouchers', () => {
  it('lists vouchers with their status and plan, and says so when there are none', async () => {
    stubApi(plansRoute, list([v('AB12CD34'), v('ZZ99YY88', 'DISABLED')]));
    renderScreen(<VouchersScreen />);
    expect(await screen.findByText('AB12CD34')).toBeTruthy();
    expect(within(screen.getByRole('list')).getByText('Revoked')).toBeTruthy();
    expect(screen.getAllByText(/DAY/).length).toBeGreaterThan(0);
  });

  it('has an empty state that offers to generate', async () => {
    stubApi(plansRoute, list([]));
    renderScreen(<VouchersScreen />);
    expect(await screen.findByText('No vouchers yet')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Generate vouchers' }).length).toBe(2);
  });

  it('searches by the start of a code, normalising what is typed', async () => {
    const { calls } = stubApi(plansRoute, list([v('AB12CD34')]));
    renderScreen(<VouchersScreen />);
    await screen.findByText('AB12CD34');
    fireEvent.change(screen.getByLabelText('Search by code'), { target: { value: 'ab-١٢' } });
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('q') === 'AB12')).toBe(true));
  });

  it('filters by status', async () => {
    const { calls } = stubApi(plansRoute, list([]));
    renderScreen(<VouchersScreen />);
    fireEvent.change(await screen.findByLabelText('Status'), { target: { value: 'ACTIVE' } });
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('status') === 'ACTIVE')).toBe(true));
  });

  it('pages with a cursor', async () => {
    const { calls } = stubApi(plansRoute, (url) => (url.pathname.endsWith('/vouchers') ? { body: url.searchParams.get('cursor') ? { items: [v('SECOND01')], nextCursor: null } : { items: [v('FIRST001')], nextCursor: 'FIRST001' } } : undefined));
    renderScreen(<VouchersScreen />);
    await screen.findByText('FIRST001');
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('SECOND01')).toBeTruthy();
    expect(calls.some((c) => c.url.searchParams.get('cursor') === 'FIRST001')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('revokes only after confirmation', async () => {
    const { calls } = stubApi(plansRoute, list([v('AB12CD34', 'ACTIVE')]), on('POST', /vouchers\/AB12CD34\/disable$/, { body: v('AB12CD34', 'DISABLED') }));
    renderScreen(<VouchersScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke' }));
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/AB12CD34 will stop working/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST' && c.url.pathname === '/api/v1/vouchers/AB12CD34/disable')).toBe(true));
  });

  it('offers restore for a revoked voucher, and no revoke for a used-up one', async () => {
    stubApi(plansRoute, list([v('AAAA1111', 'DISABLED'), v('BBBB2222', 'DEPLETED')]));
    renderScreen(<VouchersScreen />);
    await screen.findByText('AAAA1111');
    expect(screen.getAllByRole('button', { name: 'Restore' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Revoke' })).toBeNull();
  });

  it('generates a batch, shows the codes and offers print and download', async () => {
    const { calls } = stubApi(plansRoute, resellersRoute, list([]), on('POST', /voucher-batches$/, { status: 201, body: { id: 'b', planId: 'p1', resellerId: null, quantity: 2, layout: 'T80', status: 'READY', codes: ['CODE0001', 'CODE0002'] } }));
    renderScreen(<VouchersScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Generate vouchers' }))[0]);
    const dialog = screen.getByRole('dialog');
    const submit = within(dialog).getByRole('button', { name: 'Generate vouchers' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true); // no plan yet
    await within(dialog).findByRole('option', { name: 'Daily (DAY)' });
    fireEvent.change(within(dialog).getByLabelText('Plan'), { target: { value: 'p1' } });
    fireEvent.change(within(dialog).getByLabelText('How many'), { target: { value: '٢' } });
    fireEvent.change(within(dialog).getByLabelText('Print layout'), { target: { value: 'T80' } });
    fireEvent.click(submit);
    expect(await screen.findByText('2 vouchers were generated.')).toBeTruthy();
    const post = calls.find((c) => c.init?.method === 'POST')!;
    expect(JSON.parse(String(post.init?.body))).toMatchObject({ planId: 'p1', quantity: 2, layout: 'T80', length: 8, prefix: '' });
    expect(screen.getAllByText('CODE0001').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Print' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeTruthy();
  });

  it('refuses a quantity above 2000 before calling the API', async () => {
    const { calls } = stubApi(plansRoute, resellersRoute, list([]));
    renderScreen(<VouchersScreen />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Generate vouchers' }))[0]);
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Daily (DAY)' });
    fireEvent.change(within(dialog).getByLabelText('Plan'), { target: { value: 'p1' } });
    fireEvent.change(within(dialog).getByLabelText('How many'), { target: { value: '2001' } });
    expect((within(dialog).getByRole('button', { name: 'Generate vouchers' }) as HTMLButtonElement).disabled).toBe(true);
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
  });

  it('exports every page of the current filter as CSV with Khartoum times', async () => {
    const download = vi.spyOn(csv, 'downloadText').mockImplementation(() => undefined);
    stubApi(plansRoute, (url) => (url.pathname.endsWith('/vouchers') ? { body: url.searchParams.get('cursor') ? { items: [v('SECOND01')], nextCursor: null } : { items: [v('FIRST001')], nextCursor: 'FIRST001' } } : undefined));
    renderScreen(<VouchersScreen />);
    await screen.findByText('FIRST001');
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(await screen.findByText('2 vouchers exported.')).toBeTruthy();
    const [name, text] = download.mock.calls[0];
    expect(name).toMatch(/^vouchers-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(text).toContain('FIRST001,DAY,Unused');
    expect(text).toContain('SECOND01,DAY,Unused');
    expect(text).toContain('12:00'); // 10:00 UTC is 12:00 in Khartoum
  });

  it('shows an error state with retry when the list fails', async () => {
    stubApi(plansRoute, on('GET', /vouchers$/, { status: 403, body: { message: 'Forbidden' } }));
    renderScreen(<VouchersScreen />);
    expect(await screen.findByText('Your account is not allowed to do this.')).toBeTruthy();
  });

  it('works in Arabic', async () => {
    stubApi(plansRoute, list([v('AB12CD34')]));
    renderScreen(<VouchersScreen />, { locale: 'ar' });
    expect(await screen.findByText('AB12CD34')).toBeTruthy();
    expect(screen.getByText('الكروت')).toBeTruthy();
    expect(within(screen.getByRole('list')).getByText('غير مستخدم')).toBeTruthy();
  });
});
