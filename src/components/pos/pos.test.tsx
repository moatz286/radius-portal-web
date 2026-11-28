import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { on, stubApi } from '@/test/render';
import { ADMIN, RESELLER, SUPER, renderScreen } from '@/test/admin';
import { closedShift, plan, reseller, sale, shift, transaction, user as userFx } from '@/test/fixtures';
import type { Wallet } from '@/lib/admin-types';
import { PrintersScreen } from './printers';
import { SellScreen } from './sell';
import { ShiftScreen, ShiftsAdminScreen } from './shift';
import { WalletScreen } from './wallet';

const wallet: Wallet = { ...reseller(), recent: [] };
const plansRoute = on('GET', /\/api\/v1\/plans$/, { body: [plan({ id: 'p1', code: 'WEEK', name: 'Weekly', price: '1000.00' })] });
const walletRoute = on('GET', /\/api\/v1\/wallet$/, { body: wallet });
const noShift = on('GET', /\/pos\/shifts\/current$/, { status: 404, body: { statusCode: 404, message: 'No open shift', code: 'NO_OPEN_SHIFT' } });
const openShiftRoute = on('GET', /\/pos\/shifts\/current$/, { body: shift() });
const base = [plansRoute, walletRoute, noShift];
const asReseller = { user: RESELLER, locale: 'en' as const };
/** Text with the invisible left-to-right marks around amounts removed, so a sentence can be compared as it reads. */
const plain = (text: string) => (_: string, n: Element | null) => (n?.textContent ?? '').replace(/[\u2066\u2069]/g, '') === text && !Array.from(n?.children ?? []).some((c) => (c.textContent ?? '') === (n?.textContent ?? ''));
const keyOf = (c: { init?: RequestInit }) => (c.init?.headers as Record<string, string>)['idempotency-key'];
const posts = (calls: { url: URL; init?: RequestInit }[], path = '/api/v1/pos/sales') => calls.filter((c) => c.init?.method === 'POST' && c.url.pathname === path);
const pick = async (qty?: string) => {
  fireEvent.click(await screen.findByRole('radio', { name: /Weekly/ }));
  if (qty) fireEvent.change(screen.getByLabelText('How many'), { target: { value: qty } });
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('print', vi.fn());
});

describe('selling from a wallet', () => {
  it('shows what to take from the customer and what the wallet pays, then sells and shows the code and the charge', async () => {
    const { calls } = stubApi(...base, on('POST', /pos\/sales$/, { status: 201, body: sale({ codes: ['ABCD2345', 'EFGH6789'], tender: null, shiftId: null }) }));
    renderScreen(<SellScreen />, asReseller);
    await pick('٢');
    expect(screen.getByTestId('collect').textContent).toMatch(/2,000 SDG/);
    expect(screen.getByText(/1,800 SDG/)).toBeTruthy(); // after the 10% discount
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    expect((await screen.findAllByTestId('voucher-code')).map((n) => n.textContent)).toEqual(['ABCD2345', 'EFGH6789']);
    expect(screen.getByTestId('wallet-charged').textContent).toMatch(/1,800 SDG/);
    expect(JSON.parse(String(posts(calls)[0].init?.body))).toEqual({ planId: 'p1', quantity: 2, layout: 'T80' }); // no tender sent
    expect(keyOf(posts(calls)[0])).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.getByText('No shift was open, so this sale is not counted in any shift.')).toBeTruthy();
  });

  it('keeps the same Idempotency-Key when the cashier presses Sell again after a lost answer, so nothing is sold twice', async () => {
    let n = 0;
    const { calls } = stubApi(...base, on('POST', /pos\/sales$/, () => (++n === 1 ? { status: 503, body: { message: 'x' } } : { status: 201, body: sale() })));
    renderScreen(<SellScreen />, asReseller);
    await pick('2');
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    expect(await screen.findByText('The service is not available right now. Please try again in a moment.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    await screen.findAllByTestId('voucher-code');
    const keys = posts(calls).map(keyOf);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it('shows a replayed sale as the first sale and says nothing more was charged', async () => {
    stubApi(...base, on('POST', /pos\/sales$/, { status: 201, body: sale({ replayed: true }) }));
    renderScreen(<SellScreen />, asReseller);
    await pick('2');
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    expect(await screen.findByText('This sale was already made. Nothing more was charged.')).toBeTruthy();
  });

  it('uses a new key for a different sale, and when the plan, quantity or cash changes', async () => {
    const { calls } = stubApi(...base, on('POST', /pos\/sales$/, { status: 503, body: {} }));
    renderScreen(<SellScreen />, asReseller);
    await pick('2');
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    await screen.findByText(/not available/);
    fireEvent.change(screen.getByLabelText('How many'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    await waitFor(() => expect(posts(calls)).toHaveLength(2));
    fireEvent.change(screen.getByLabelText('Cash received (optional)'), { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    await waitFor(() => expect(posts(calls)).toHaveLength(3));
    const [a, b, c] = posts(calls).map(keyOf);
    expect(new Set([a, b, c]).size).toBe(3);
  });

  it('after a reload, offers the unanswered sale again with its original key', async () => {
    sessionStorage.setItem('pos_pending_sale', JSON.stringify({ key: 'old-key-1234', planId: 'p1', quantity: 3, received: '' }));
    const { calls } = stubApi(...base, on('POST', /pos\/sales$/, { status: 201, body: sale() }));
    renderScreen(<SellScreen />, asReseller);
    expect(await screen.findByTestId('resumed')).toBeTruthy();
    expect((screen.getByLabelText('How many') as HTMLInputElement).value).toBe('3');
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    await screen.findAllByTestId('voucher-code');
    expect(keyOf(posts(calls)[0])).toBe('old-key-1234');
    expect(sessionStorage.getItem('pos_pending_sale')).toBeNull();
  });

  it('answers WALLET_INSUFFICIENT with how much can still be spent, and starts the next attempt with a new key', async () => {
    const { calls } = stubApi(...base, on('POST', /pos\/sales$/, { status: 402, body: { statusCode: 402, error: 'Payment Required', message: 'Insufficient balance', code: 'WALLET_INSUFFICIENT', available: '500.00' } }));
    renderScreen(<SellScreen />, asReseller);
    await pick('2');
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    expect(await screen.findByText(plain('The wallet balance is not enough for this sale. You can spend up to 500 SDG.'))).toBeTruthy();
    expect(sessionStorage.getItem('pos_pending_sale')).toBeNull(); // a refusal: nothing is waiting to be confirmed
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    await waitFor(() => expect(posts(calls)).toHaveLength(2));
    expect(keyOf(posts(calls)[1])).not.toBe(keyOf(posts(calls)[0]));
  });

  it('does not allow a quantity outside 1 to 200', async () => {
    const { calls } = stubApi(...base);
    renderScreen(<SellScreen />, asReseller);
    await pick('201');
    expect((screen.getByRole('button', { name: 'Sell' }) as HTMLButtonElement).disabled).toBe(true);
    expect(posts(calls)).toHaveLength(0);
  });

  it('has empty and error states', async () => {
    stubApi(on('GET', /plans$/, { body: [] }), walletRoute, noShift);
    const first = renderScreen(<SellScreen />, asReseller);
    expect(await screen.findByText('No plans to sell')).toBeTruthy();
    first.unmount();
    stubApi(on('GET', /plans$/, { status: 500, body: {} }), walletRoute, noShift);
    renderScreen(<SellScreen />, asReseller);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('is usable in Arabic, with amounts kept left to right', async () => {
    stubApi(...base);
    renderScreen(<SellScreen />, { ...asReseller, locale: 'ar' });
    fireEvent.click(await screen.findByRole('radio', { name: /Weekly/ }));
    expect(screen.getByTestId('collect').textContent).toBe('⁦1,000 SDG⁩');
    expect(screen.getByRole('button', { name: 'بيع' })).toBeTruthy();
  });
});

describe('cash tender', () => {
  it('shows the change as the cashier types the cash, sends the tender, and shows the change due on the receipt', async () => {
    const { calls } = stubApi(...base, on('POST', /pos\/sales$/, { status: 201, body: sale() }));
    renderScreen(<SellScreen />, asReseller);
    await pick('2');
    fireEvent.change(screen.getByLabelText('Cash received (optional)'), { target: { value: '٣٠٠٠' } });
    expect(screen.getByTestId('change-preview').textContent).toMatch(/Change due: .*1,000 SDG/);
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    expect((await screen.findByTestId('change-due')).textContent).toMatch(/1,000 SDG/);
    expect(screen.getByTestId('cash-received').textContent).toMatch(/3,000 SDG/);
    expect(JSON.parse(String(posts(calls)[0].init?.body))).toEqual({ planId: 'p1', quantity: 2, layout: 'T80', tender: { method: 'CASH', received: '3000' } });
  });

  it('will not send cash that is less than the price, and says so', async () => {
    const { calls } = stubApi(...base);
    renderScreen(<SellScreen />, asReseller);
    await pick('2');
    fireEvent.change(screen.getByLabelText('Cash received (optional)'), { target: { value: '1500' } });
    expect(screen.getByText('The cash is less than the price.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Sell' }) as HTMLButtonElement).disabled).toBe(true);
    expect(posts(calls)).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Cash received (optional)'), { target: { value: '2000' } }); // exact cash is fine
    expect((screen.getByRole('button', { name: 'Sell' }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByTestId('change-preview').textContent).toMatch(/0 SDG/);
  });

  it('shows TENDER_TOO_LOW from the server with the price and the cash it saw (the price may have changed)', async () => {
    stubApi(...base, on('POST', /pos\/sales$/, { status: 400, body: { statusCode: 400, error: 'Bad Request', message: 'Cash received is less than the price', code: 'TENDER_TOO_LOW', retailTotal: '2500.00', received: '2000.00' } }));
    renderScreen(<SellScreen />, asReseller);
    await pick('2');
    fireEvent.change(screen.getByLabelText('Cash received (optional)'), { target: { value: '2000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    expect(await screen.findByText(plain('The cash received (2,000 SDG) is less than the price (2,500 SDG).'))).toBeTruthy();
  });

  it('rejects a cash amount that is not a number', async () => {
    stubApi(...base);
    renderScreen(<SellScreen />, asReseller);
    await pick('1');
    fireEvent.change(screen.getByLabelText('Cash received (optional)'), { target: { value: 'abc' } });
    expect((screen.getByLabelText('Cash received (optional)') as HTMLInputElement).value).toBe('');
    expect((screen.getByRole('button', { name: 'Sell' }) as HTMLButtonElement).disabled).toBe(false); // empty cash means no tender
  });
});

describe('a provider admin selling directly', () => {
  it('sells with no wallet: no wallet is asked for, no discount is applied, and the receipt has no wallet lines', async () => {
    const { calls } = stubApi(plansRoute, on('GET', /pos\/shifts\/current$/, { body: shift() }), on('POST', /pos\/sales$/, { status: 201, body: sale({ total: '0.00', balance: null, retailTotal: '2000.00', tender: { method: 'CASH', received: '2000.00', change: '0.00' } }) }));
    renderScreen(<SellScreen />, { user: ADMIN });
    await pick('2');
    expect(screen.getByTestId('collect').textContent).toMatch(/2,000 SDG/);
    expect(screen.queryByText('Charged to your wallet')).toBeNull();
    expect(screen.getByText('A direct sale: no wallet is charged. The price goes straight to the till.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    await screen.findAllByTestId('voucher-code');
    expect(screen.queryByTestId('wallet-charged')).toBeNull();
    expect(calls.some((c) => c.url.pathname === '/api/v1/wallet')).toBe(false); // an admin has no wallet to read
  });

  it('shows the open shift, and a platform operator sells for the provider they chose', async () => {
    const { calls } = stubApi(plansRoute, on('GET', /pos\/shifts\/current$/, { body: shift() }));
    renderScreen(<SellScreen />, { user: SUPER, tenantId: 't-9' });
    await screen.findByRole('radio', { name: /Weekly/ });
    expect(calls.find((c) => c.url.pathname === '/api/v1/plans')!.url.searchParams.get('tenantId')).toBe('t-9');
    expect(calls.some((c) => c.url.pathname.includes('/pos/shifts'))).toBe(false); // an operator has no till
  });

  it('hides plans that are not for sale', async () => {
    stubApi(on('GET', /plans$/, { body: [plan({ id: 'a', name: 'Weekly' }), plan({ id: 'b', name: 'Retired', isActive: false })] }), openShiftRoute);
    renderScreen(<SellScreen />, { user: ADMIN });
    await screen.findByRole('radio', { name: /Weekly/ });
    expect(screen.queryByRole('radio', { name: /Retired/ })).toBeNull();
  });
});

describe('shift banner on the sell screen', () => {
  it('says when a shift is open and since when, in Khartoum time', async () => {
    stubApi(plansRoute, walletRoute, openShiftRoute);
    renderScreen(<SellScreen />, asReseller);
    expect((await screen.findByTestId('shift-banner')).textContent).toContain('Shift open since 10:00');
  });
  it('offers to open a shift when there is none', async () => {
    stubApi(...base);
    renderScreen(<SellScreen />, asReseller);
    expect((await screen.findByTestId('shift-banner')).textContent).toContain('No shift is open');
    expect(screen.getByRole('link', { name: 'Open a shift' }).getAttribute('href')).toBe('/pos/shift');
  });
});

describe('shifts', () => {
  const none = (extra: ReturnType<typeof on>[] = []) => [noShift, on('GET', /\/pos\/shifts$/, { body: { items: [], nextCursor: null } }), ...extra];

  it('opens a shift with an opening float', async () => {
    let current = false;
    const { calls } = stubApi(
      on('GET', /\/pos\/shifts\/current$/, () => (current ? { body: shift() } : { status: 404, body: { statusCode: 404, message: 'x', code: 'NO_OPEN_SHIFT' } })),
      on('POST', /\/pos\/shifts\/open$/, () => { current = true; return { status: 201, body: shift() }; }),
      on('GET', /\/pos\/shifts$/, { body: { items: [], nextCursor: null } }),
    );
    renderScreen(<ShiftScreen />, asReseller);
    expect(await screen.findByText('No shift is open')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Opening float'), { target: { value: '١٠٠٠' } });
    fireEvent.change(screen.getByLabelText('Notes (optional)'), { target: { value: 'Morning' } });
    fireEvent.click(screen.getByRole('button', { name: 'Open shift' }));
    expect(await screen.findByText('Open shift', { selector: 'h2' })).toBeTruthy();
    expect(JSON.parse(String(posts(calls, '/api/v1/pos/shifts/open')[0].init?.body))).toEqual({ openingFloat: '1000', notes: 'Morning' });
    expect(screen.getByTestId('expected-cash').textContent).toMatch(/3,000 SDG/);
  });

  it('opens with no float at all when the field is empty', async () => {
    const { calls } = stubApi(...none([on('POST', /\/pos\/shifts\/open$/, { status: 201, body: shift() })]));
    renderScreen(<ShiftScreen />, asReseller);
    fireEvent.click(await screen.findByRole('button', { name: 'Open shift' }));
    await waitFor(() => expect(posts(calls, '/api/v1/pos/shifts/open')).toHaveLength(1));
    expect(JSON.parse(String(posts(calls, '/api/v1/pos/shifts/open')[0].init?.body))).toEqual({});
  });

  it('handles SHIFT_ALREADY_OPEN: says so and shows the shift that is open', async () => {
    let current = false;
    stubApi(
      on('GET', /\/pos\/shifts\/current$/, () => (current ? { body: shift() } : { status: 404, body: { statusCode: 404, message: 'x', code: 'NO_OPEN_SHIFT' } })),
      on('POST', /\/pos\/shifts\/open$/, () => { current = true; return { status: 409, body: { statusCode: 409, message: 'Already open', code: 'SHIFT_ALREADY_OPEN', shiftId: 's1' } }; }),
      on('GET', /\/pos\/shifts$/, { body: { items: [], nextCursor: null } }),
    );
    renderScreen(<ShiftScreen />, asReseller);
    fireEvent.click(await screen.findByRole('button', { name: 'Open shift' }));
    expect(await screen.findByText('Open shift', { selector: 'h2' })).toBeTruthy(); // the open one is shown
  });

  it('closes a shift with the counted cash and shows the variance: short', async () => {
    const { calls } = stubApi(openShiftRoute, on('GET', /\/pos\/shifts$/, { body: { items: [], nextCursor: null } }), on('POST', /\/pos\/shifts\/s1\/close$/, { status: 201, body: closedShift() }));
    renderScreen(<ShiftScreen />, asReseller);
    fireEvent.click(await screen.findByRole('button', { name: 'Close shift' }));
    const d = screen.getByRole('dialog');
    expect(within(d).getByText(/The drawer should hold .*3,000 SDG/)).toBeTruthy();
    const confirm = within(d).getByRole('button', { name: 'Close shift' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true); // the counted cash is required
    fireEvent.change(within(d).getByLabelText('Counted cash'), { target: { value: '٢٩٥٠' } });
    fireEvent.click(confirm);
    expect(await screen.findByText('Shift closed')).toBeTruthy();
    expect(screen.getByTestId('counted-cash').textContent).toMatch(/2,950 SDG/);
    expect(screen.getByTestId('variance').textContent).toMatch(/Short by .*50 SDG/);
    expect(JSON.parse(String(posts(calls, '/api/v1/pos/shifts/s1/close')[0].init?.body))).toEqual({ countedCash: '2950' });
  });

  it.each([
    ['0.00', 'Balanced'],
    ['25.00', /Over by .*25 SDG/],
    ['-50.00', /Short by .*50 SDG/],
  ])('shows a variance of %s', async (variance, shown) => {
    stubApi(openShiftRoute, on('GET', /\/pos\/shifts$/, { body: { items: [], nextCursor: null } }), on('POST', /close$/, { status: 201, body: closedShift({ variance }) }));
    renderScreen(<ShiftScreen />, asReseller);
    fireEvent.click(await screen.findByRole('button', { name: 'Close shift' }));
    fireEvent.change(screen.getByLabelText('Counted cash'), { target: { value: '3000' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close shift' }));
    const v = await screen.findByTestId('variance');
    expect(typeof shown === 'string' ? v.textContent : v.textContent).toMatch(shown);
  });

  it('handles SHIFT_CLOSED: says it is already closed', async () => {
    stubApi(openShiftRoute, on('GET', /\/pos\/shifts$/, { body: { items: [], nextCursor: null } }), on('POST', /close$/, { status: 409, body: { statusCode: 409, message: 'Closed', code: 'SHIFT_CLOSED' } }));
    renderScreen(<ShiftScreen />, asReseller);
    fireEvent.click(await screen.findByRole('button', { name: 'Close shift' }));
    fireEvent.change(screen.getByLabelText('Counted cash'), { target: { value: '3000' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close shift' }));
    expect(await screen.findByText('This shift is already closed.')).toBeTruthy();
  });

  it('lists past shifts with their totals and variance, and filters by status and Khartoum day', async () => {
    const { calls } = stubApi(noShift, on('GET', /\/pos\/shifts$/, { body: { items: [closedShift({ id: 'old' })], nextCursor: null } }));
    renderScreen(<ShiftScreen />, asReseller);
    expect((await screen.findAllByTestId('sales-count'))[0].textContent).toBe('1');
    expect(screen.getByTestId('variance').textContent).toMatch(/Short by/);
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'CLOSED' } });
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-20' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-27' } });
    await waitFor(() => expect(calls.some((c) => c.url.pathname === '/api/v1/pos/shifts' && c.url.searchParams.get('status') === 'CLOSED' && c.url.searchParams.get('from') === '2026-11-20' && c.url.searchParams.get('to') === '2026-11-27')).toBe(true));
  });

  it('has empty and error states', async () => {
    stubApi(...none());
    const first = renderScreen(<ShiftScreen />, asReseller);
    expect(await screen.findByText('No shifts match.')).toBeTruthy();
    first.unmount();
    stubApi(on('GET', /pos\/shifts\/current$/, { status: 500, body: {} }), on('GET', /pos\/shifts$/, { status: 500, body: {} }));
    renderScreen(<ShiftScreen />, asReseller);
    expect((await screen.findAllByRole('button', { name: 'Try again' })).length).toBeGreaterThan(0);
  });

  it('is in Arabic too', async () => {
    stubApi(...none());
    renderScreen(<ShiftScreen />, { ...asReseller, locale: 'ar' });
    expect(await screen.findByText('لا توجد وردية مفتوحة')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'فتح وردية' })).toBeTruthy();
  });

  it('gives the platform operator no till', () => {
    const { calls } = stubApi();
    renderScreen(<ShiftScreen />, { user: SUPER });
    expect(screen.getByText(/Shifts belong to a provider's users/)).toBeTruthy();
    expect(calls).toHaveLength(0);
  });
});

describe('the admin view of every shift', () => {
  it('lists the tenant\'s shifts with the cashier, filters by cashier, and lets an admin close an open one', async () => {
    const { calls } = stubApi(
      on('GET', /\/users$/, { body: [userFx({ id: 'u2', email: 'kiosk@x.test' })] }),
      on('GET', /\/pos\/shifts$/, { body: { items: [shift({ id: 'open1' }), closedShift({ id: 'c1' })], nextCursor: null } }),
      on('POST', /\/pos\/shifts\/open1\/close$/, { status: 201, body: closedShift({ id: 'open1' }) }),
    );
    renderScreen(<ShiftsAdminScreen />, { user: ADMIN });
    expect((await screen.findAllByText('kiosk@x.test', { selector: 'bdi' })).length).toBe(2);
    await waitFor(() => expect(within(screen.getByLabelText('Cashier')).getByRole('option', { name: 'kiosk@x.test' })).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Cashier'), { target: { value: 'u2' } });
    await waitFor(() => expect(calls.some((c) => c.url.pathname === '/api/v1/pos/shifts' && c.url.searchParams.get('userId') === 'u2')).toBe(true));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Close shift' }))[0]);
    fireEvent.change(screen.getByLabelText('Counted cash'), { target: { value: '2950' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close shift' }));
    await waitFor(() => expect(posts(calls, '/api/v1/pos/shifts/open1/close')).toHaveLength(1));
  });

  it('asks a platform operator to choose a provider first (the API needs tenantId)', async () => {
    const { calls } = stubApi();
    renderScreen(<ShiftsAdminScreen />, { user: SUPER });
    expect(screen.getByText('Choose a provider first')).toBeTruthy();
    expect(calls).toHaveLength(0);
  });
});

describe('wallet and top-up', () => {
  const topup = { id: 'pay1', code: 'K7M2QX', amount: '2500.50', kind: 'TOPUP', status: 'OPEN', expiresAt: new Date(Date.now() + 3_600_000).toISOString(), payTo: { account: '1000 2000 3000 0001', title: 'Shop Internet' } };
  const walletWith = on('GET', /\/api\/v1\/wallet$/, { body: { ...wallet, recent: [transaction({ type: 'TOPUP', amount: '2500.00' })] } });

  it('shows what can be spent and the latest movements', async () => {
    stubApi(walletWith);
    renderScreen(<WalletScreen />, asReseller);
    expect(await screen.findByText('Top-up', { selector: 'p' })).toBeTruthy();
    expect(screen.getAllByText(/98,200 SDG/).length).toBeGreaterThan(0);
    expect(screen.getByText('10.00%')).toBeTruthy();
  });

  it('starts a top-up, shows the account, the exact amount and the code, then waits for approval and refreshes the balance', async () => {
    let status = 'OPEN';
    const { calls } = stubApi(
      walletWith,
      on('POST', /\/wallet\/topups$/, { status: 201, body: topup }),
      on('GET', /\/payments\/pay1\/status$/, () => ({ body: { id: 'pay1', code: 'K7M2QX', amount: '2500.50', kind: 'TOPUP', status, expiresAt: topup.expiresAt } })),
      on('POST', /\/payments\/pay1\/receipt$/, () => { status = 'AWAITING_REVIEW'; return { status: 201, body: { receiptId: 'r1', status: 'AWAITING_REVIEW' } }; }),
    );
    renderScreen(<WalletScreen />, asReseller);
    fireEvent.click(await screen.findByRole('button', { name: 'Top up the wallet' }));
    fireEvent.change(screen.getByLabelText('Amount to add'), { target: { value: '٢٥٠٠٫٥٠' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('1000 2000 3000 0001')).toBeTruthy();
    expect(screen.getByText('Shop Internet')).toBeTruthy();
    expect(screen.getByText('K7M2QX')).toBeTruthy();
    expect(screen.getByText(/Send .*2,500\.5 SDG.* by Bankak/)).toBeTruthy();
    expect(JSON.parse(String(posts(calls, '/api/v1/wallet/topups')[0].init?.body))).toEqual({ amount: '2500.50' });

    // The receipt goes straight to the API (no sign-in needed: the payment id is the secret).
    fireEvent.change(screen.getByLabelText('Transaction number'), { target: { value: '٢٠٠٠٠٠٠٠٠٠١' } });
    const file = new File(['x'], 'r.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Receipt screenshot'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Send receipt' }));
    expect(await screen.findByText('We received your receipt')).toBeTruthy();
    const upload = calls.find((c) => c.url.pathname === '/payments/pay1/receipt')!;
    expect(upload.url.origin).toBe('https://api.test');
    expect(upload.url.searchParams.get('trxId')).toBe('20000000001');
  });

  it('polls while waiting and, once PAID, says so and reads the new balance', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let status = 'AWAITING_REVIEW';
      const { calls } = stubApi(walletWith, on('POST', /\/wallet\/topups$/, { status: 201, body: { ...topup, status: 'AWAITING_REVIEW' } }), on('GET', /\/payments\/pay1\/status$/, () => ({ body: { id: 'pay1', code: 'K7M2QX', amount: '2500.50', kind: 'TOPUP', status, expiresAt: topup.expiresAt } })));
      renderScreen(<WalletScreen />, asReseller);
      fireEvent.click(await screen.findByRole('button', { name: 'Top up the wallet' }));
      fireEvent.change(screen.getByLabelText('Amount to add'), { target: { value: '2500.50' } });
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
      expect(await screen.findByText('We received your receipt')).toBeTruthy();
      const walletReads = () => calls.filter((c) => c.url.pathname === '/api/v1/wallet').length;
      const before = walletReads();
      status = 'PAID';
      await vi.advanceTimersByTimeAsync(5200);
      expect(await screen.findByText('Top-up complete')).toBeTruthy();
      await waitFor(() => expect(walletReads()).toBeGreaterThan(before));
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the reason when a receipt is rejected, and lets the reseller send another', async () => {
    stubApi(
      walletWith,
      on('POST', /\/wallet\/topups$/, { status: 201, body: topup }),
      on('GET', /\/payments\/pay1\/status$/, { body: { id: 'pay1', code: 'K7M2QX', amount: '2500.50', kind: 'TOPUP', status: 'OPEN', expiresAt: topup.expiresAt, rejectReason: 'Amount does not match' } }),
    );
    renderScreen(<WalletScreen />, asReseller);
    fireEvent.click(await screen.findByRole('button', { name: 'Top up the wallet' }));
    fireEvent.change(screen.getByLabelText('Amount to add'), { target: { value: '2500.50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText(/Amount does not match/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send receipt' })).toBeTruthy();
  });

  it('maps the upload errors by code', async () => {
    stubApi(
      walletWith,
      on('POST', /\/wallet\/topups$/, { status: 201, body: topup }),
      on('GET', /\/payments\/pay1\/status$/, { body: { id: 'pay1', code: 'K7M2QX', amount: '2500.50', kind: 'TOPUP', status: 'OPEN', expiresAt: topup.expiresAt } }),
      on('POST', /\/payments\/pay1\/receipt$/, { status: 409, body: { statusCode: 409, message: 'x', code: 'RECEIPT_DUPLICATE_TRX' } }),
    );
    renderScreen(<WalletScreen />, asReseller);
    fireEvent.click(await screen.findByRole('button', { name: 'Top up the wallet' }));
    fireEvent.change(screen.getByLabelText('Amount to add'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByText('K7M2QX');
    fireEvent.change(screen.getByLabelText('Transaction number'), { target: { value: '20000000001' } });
    fireEvent.change(screen.getByLabelText('Receipt screenshot'), { target: { files: [new File(['x'], 'r.png', { type: 'image/png' })] } });
    fireEvent.click(screen.getByRole('button', { name: 'Send receipt' }));
    expect(await screen.findByText('This receipt or transaction number was already used for a payment.')).toBeTruthy();
  });

  it('says so when the provider has no receiving account yet (409), and when the top-up expired', async () => {
    stubApi(walletWith, on('POST', /\/wallet\/topups$/, { status: 409, body: { statusCode: 409, message: 'No receiving account' } }));
    const first = renderScreen(<WalletScreen />, asReseller);
    fireEvent.click(await screen.findByRole('button', { name: 'Top up the wallet' }));
    fireEvent.change(screen.getByLabelText('Amount to add'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('The provider has not set up a receiving account yet. Please contact them.')).toBeTruthy();
    first.unmount();
    stubApi(walletWith, on('POST', /\/wallet\/topups$/, { status: 201, body: topup }), on('GET', /\/payments\/pay1\/status$/, { body: { id: 'pay1', code: 'K7M2QX', amount: '2500.50', kind: 'TOPUP', status: 'EXPIRED', expiresAt: topup.expiresAt } }));
    renderScreen(<WalletScreen />, asReseller);
    fireEvent.click(await screen.findByRole('button', { name: 'Top up the wallet' }));
    fireEvent.change(screen.getByLabelText('Amount to add'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('This top-up has expired')).toBeTruthy();
  });

  it('will not start a top-up of zero', async () => {
    stubApi(walletWith);
    renderScreen(<WalletScreen />, asReseller);
    fireEvent.click(await screen.findByRole('button', { name: 'Top up the wallet' }));
    fireEvent.change(screen.getByLabelText('Amount to add'), { target: { value: '0' } });
    expect((screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('printing', () => {
  it('remembers the printer choice on this device', () => {
    renderScreen(<PrintersScreen />, asReseller);
    fireEvent.change(screen.getByLabelText('Print with'), { target: { value: 'rawbt' } });
    fireEvent.change(screen.getByLabelText('Paper'), { target: { value: 'T58' } });
    expect(JSON.parse(localStorage.getItem('pos_print_prefs')!)).toEqual({ mode: 'rawbt', layout: 'T58' });
    expect(screen.getByText(/RawBT app installed/)).toBeTruthy();
  });
});
