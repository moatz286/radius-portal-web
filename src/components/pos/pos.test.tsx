import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { on, stubApi } from '@/test/render';
import { RESELLER, renderScreen } from '@/test/admin';
import type { Plan, Transaction, Wallet } from '@/lib/admin-types';
import { khartoumDay } from '@/lib/khartoum';
import { PrintersScreen } from './printers';
import { SellScreen } from './sell';
import { ShiftScreen } from './shift';
import { WalletScreen } from './wallet';

const plan = (over: Partial<Plan> = {}): Plan => ({ id: 'p1', tenantId: 't1', code: 'DAY', name: 'Daily', price: '1500.00', validitySeconds: 86_400, uptimeSeconds: null, dataMiB: 2048, downKbps: 2048, upKbps: 512, simultaneousUse: 1, macBind: false, idleTimeout: null, interimInterval: 300, isActive: true, ...over });
const wallet: Wallet = { id: 'r1', tenantId: 't1', parentId: null, name: 'Corner Shop', phone: null, balance: '5000.00', creditLimit: '0.00', available: '5000.00', discountPct: '10.00', isActive: true, recent: [] };
const sale = (codes: string[]) => ({ transactionId: 'tx1', batchId: 'b1', total: '1350.00', balance: '3650.00', layout: 'T80', plan: { id: 'p1', code: 'DAY', name: 'Daily', price: '1500.00' }, codes });
const base = [on('GET', /\/api\/v1\/plans$/, { body: [plan()] }), on('GET', /\/api\/v1\/wallet$/, { body: wallet })];
const opts = { user: RESELLER, locale: 'en' as const };

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('print', vi.fn());
});

describe('selling', () => {
  it('shows what to take from the customer and what the wallet is charged, then sells and shows the code', async () => {
    const { calls } = stubApi(...base, on('POST', /pos\/sales$/, { status: 201, body: sale(['AB12CD34']) }));
    renderScreen(<SellScreen />, opts);
    fireEvent.click(await screen.findByRole('radio', { name: /Daily/ }));
    fireEvent.change(screen.getByLabelText('How many'), { target: { value: '٢' } });
    expect(screen.getByTestId('collect').textContent).toMatch(/3,000 SDG/);
    expect(screen.getByText(/2,700 SDG/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    expect(await screen.findByTestId('voucher-code')).toBeTruthy();
    expect(screen.getByTestId('voucher-code').textContent).toBe('AB12CD34');
    const post = calls.find((c) => c.init?.method === 'POST')!;
    expect(JSON.parse(String(post.init?.body))).toEqual({ planId: 'p1', quantity: 2, layout: 'T80' });
    expect((post.init?.headers as Record<string, string>)['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.getByRole('button', { name: 'Print' })).toBeTruthy();
  });

  it('prints through the browser when asked', async () => {
    stubApi(...base, on('POST', /pos\/sales$/, { status: 201, body: sale(['AB12CD34']) }));
    renderScreen(<SellScreen />, opts);
    fireEvent.click(await screen.findByRole('radio', { name: /Daily/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Print' }));
    expect(window.print).toHaveBeenCalled();
  });

  it('keeps the same idempotency key when the cashier presses again after a failure, so the customer is never charged twice', async () => {
    let n = 0;
    const { calls } = stubApi(...base, on('POST', /pos\/sales$/, () => (++n === 1 ? { status: 503, body: { message: 'x' } } : { status: 201, body: sale(['AB12CD34']) })));
    renderScreen(<SellScreen />, opts);
    fireEvent.click(await screen.findByRole('radio', { name: /Daily/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    expect(await screen.findByText('The service is not available right now. Please try again in a moment.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    await screen.findByTestId('voucher-code');
    const keys = calls.filter((c) => c.init?.method === 'POST').map((c) => (c.init?.headers as Record<string, string>)['idempotency-key']);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it('uses a new key for a different sale', async () => {
    const { calls } = stubApi(...base, on('POST', /pos\/sales$/, { status: 201, body: sale(['AB12CD34']) }));
    renderScreen(<SellScreen />, opts);
    fireEvent.click(await screen.findByRole('radio', { name: /Daily/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New sale' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Daily/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    await waitFor(() => expect(calls.filter((c) => c.init?.method === 'POST')).toHaveLength(2));
    const [a, b] = calls.filter((c) => c.init?.method === 'POST').map((c) => (c.init?.headers as Record<string, string>)['idempotency-key']);
    expect(a).not.toBe(b);
  });

  it('says plainly when the wallet cannot cover the sale', async () => {
    stubApi(...base, on('POST', /pos\/sales$/, { status: 402, body: { message: 'Insufficient balance' } }));
    renderScreen(<SellScreen />, opts);
    fireEvent.click(await screen.findByRole('radio', { name: /Daily/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    expect(await screen.findByText(/wallet balance is not enough/)).toBeTruthy();
  });

  it('does not allow a quantity outside 1 to 200', async () => {
    const { calls } = stubApi(...base);
    renderScreen(<SellScreen />, opts);
    fireEvent.click(await screen.findByRole('radio', { name: /Daily/ }));
    fireEvent.change(screen.getByLabelText('How many'), { target: { value: '201' } });
    expect((screen.getByRole('button', { name: 'Sell' }) as HTMLButtonElement).disabled).toBe(true);
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
  });

  it('has empty and error states', async () => {
    stubApi(on('GET', /plans$/, { body: [] }), on('GET', /wallet$/, { body: wallet }));
    renderScreen(<SellScreen />, opts);
    expect(await screen.findByText('No plans to sell')).toBeTruthy();
  });
  it('shows an error when plans cannot load', async () => {
    stubApi(on('GET', /plans$/, { status: 500, body: {} }), on('GET', /wallet$/, { body: wallet }));
    renderScreen(<SellScreen />, opts);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });
  it('is usable in Arabic, with amounts kept left to right', async () => {
    stubApi(...base);
    renderScreen(<SellScreen />, { ...opts, locale: 'ar' });
    fireEvent.click(await screen.findByRole('radio', { name: /Daily/ }));
    expect(screen.getByText('بيع كرت')).toBeTruthy();
    expect(screen.getByTestId('collect').textContent).toBe('⁦1,500 SDG⁩');
    expect(screen.getByRole('button', { name: 'بيع' })).toBeTruthy();
  });
});

describe('my shift', () => {
  const today = khartoumDay();
  const at = (h: number) => new Date(`${today}T${String(h).padStart(2, '0')}:00:00+02:00`).toISOString();
  const tx = (id: string, qty: number, cost: string, over: Partial<Transaction> = {}): Transaction => ({ id, type: 'VOUCHER_SALE', status: 'SUCCEEDED', amount: `-${cost}`, balanceAfter: '0.00', resellerId: 'r1', batchId: `b-${id}`, meta: { planCode: 'DAY', quantity: qty, unitPrice: '1500.00' }, createdAt: at(9), ...over });

  it('totals the day: cash to have in the drawer, sales, vouchers and wallet cost', async () => {
    stubApi(on('GET', /transactions$/, { body: { items: [tx('a', 2, '2700.00', { createdAt: at(11) }), tx('b', 1, '1350.00')], nextCursor: null } }));
    renderScreen(<ShiftScreen />, opts);
    await screen.findByTestId('shift-cash');
    expect(screen.getByTestId('shift-cash').textContent).toMatch(/4,500 SDG/);
    expect(screen.getByTestId('shift-count').textContent).toBe('2');
    expect(screen.getByTestId('shift-vouchers').textContent).toBe('3');
    expect(screen.getByText(/4,050 SDG/)).toBeTruthy();
  });

  it('leaves a refunded sale out of the totals and marks it', async () => {
    stubApi(on('GET', /transactions$/, { body: { items: [tx('a', 2, '2700.00'), tx('r', 0, '0', { type: 'REFUND', amount: '2700.00', meta: { refundOf: 'a' } })], nextCursor: null } }));
    renderScreen(<ShiftScreen />, opts);
    expect(await screen.findByText('Refunded')).toBeTruthy();
    expect(screen.getByTestId('shift-count').textContent).toBe('0');
    expect(screen.getByTestId('shift-cash').textContent).toMatch(/^⁦0 SDG/);
  });

  it('reprints a sale from its batch', async () => {
    const { calls } = stubApi(on('GET', /transactions$/, { body: { items: [tx('a', 1, '1350.00')], nextCursor: null } }), on('GET', /vouchers$/, { body: { items: [{ code: 'ZZ99YY88' }], nextCursor: null } }));
    renderScreen(<ShiftScreen />, opts);
    fireEvent.click(await screen.findByRole('button', { name: 'Print again' }));
    await waitFor(() => expect(calls.some((c) => c.url.pathname === '/api/v1/vouchers' && c.url.searchParams.get('batchId') === 'b-a')).toBe(true));
    await waitFor(() => expect(window.print).toHaveBeenCalled());
  });

  it('has an empty state', async () => {
    stubApi(on('GET', /transactions$/, { body: { items: [], nextCursor: null } }));
    renderScreen(<ShiftScreen />, opts);
    expect(await screen.findByText('No sales on this day.')).toBeTruthy();
  });
  it('has an error state', async () => {
    stubApi(on('GET', /transactions$/, { status: 500, body: {} }));
    renderScreen(<ShiftScreen />, opts);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('wallet and printing', () => {
  it('shows what can be spent and the latest movements', async () => {
    stubApi(on('GET', /wallet$/, { body: { ...wallet, recent: [{ id: 'x', type: 'VOUCHER_SALE', status: 'SUCCEEDED', amount: '-1350.00', balanceAfter: '3650.00', resellerId: 'r1', batchId: null, meta: null, createdAt: '2026-11-27T10:00:00Z' }] } }));
    renderScreen(<WalletScreen />, opts);
    expect(await screen.findByText('Voucher sale')).toBeTruthy();
    expect(screen.getAllByText(/5,000 SDG/).length).toBeGreaterThan(0);
    expect(screen.getByText('10.00%')).toBeTruthy();
  });
  it('remembers the printer choice on this device', () => {
    renderScreen(<PrintersScreen />, opts);
    fireEvent.change(screen.getByLabelText('Print with'), { target: { value: 'rawbt' } });
    fireEvent.change(screen.getByLabelText('Paper'), { target: { value: 'T58' } });
    expect(JSON.parse(localStorage.getItem('pos_print_prefs')!)).toEqual({ mode: 'rawbt', layout: 'T58' });
    expect(screen.getByText(/RawBT app installed/)).toBeTruthy();
  });
});
