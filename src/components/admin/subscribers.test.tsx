import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SubscriberSummary, UsageHistory } from '@/lib/admin-types';
import { plan, subscriber, subscriberDetail } from '@/test/fixtures';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { SubscriberDetailScreen } from './subscriber-detail';
import { SubscribersScreen } from './subscribers';

const summary: SubscriberSummary = { total: 40, pending: 2, active: 30, expired: 6, disabled: 2, online: 11, expiringIn3Days: 4, debtors: 3, totalDebt: '4500.00', totalCredit: '900.00' };
/** Money is wrapped in direction marks so it reads the same in Arabic; tests compare the visible words. */
const plain = (text: string) => (content: string) => content.replace(/[\u2066\u2069]/g, '') === text;
const ID = '11111111-1111-4111-8111-111111111111';

const list = (items = [subscriber(), subscriber({ id: '2', username: 'omar', fullName: 'Omar Salih', status: 'EXPIRED', daysLeft: -3, balance: '-500.00', online: true })]) =>
  on('GET', /\/api\/v1\/subscribers$/, { body: { items, nextCursor: null } });
const base = [on('GET', /subscribers\/summary$/, { body: summary }), on('GET', /\/api\/v1\/plans$/, { body: [plan()] }), on('GET', /subscriber-groups$/, { body: [{ id: 'g1', name: 'North tower', notes: null, subscribers: 3 }] })];

describe('subscribers list', () => {
  it('shows the counts and each customer with status, time left and what they owe', async () => {
    stubApi(list(), ...base);
    renderScreen(<SubscribersScreen />);
    expect(await screen.findByText('Ali Hassan')).toBeTruthy();
    expect(screen.getByText('Omar Salih')).toBeTruthy();
    expect(screen.getByText(plain('Owes 500 SDG'))).toBeTruthy();
    expect(screen.getByText('ended 3 days ago', { exact: false })).toBeTruthy();
    expect(await screen.findByText('40')).toBeTruthy();
    expect(screen.getByText(plain('Owing (4,500 SDG)'))).toBeTruthy();
    expect(screen.getByRole('link', { name: /Ali Hassan/ }).getAttribute('href')).toBe('/subscribers/11111111-1111-4111-8111-111111111111');
  });

  it('asks the server for the filter a tile stands for', async () => {
    const { calls } = stubApi(list(), ...base);
    renderScreen(<SubscribersScreen />);
    await screen.findByText('Ali Hassan');
    fireEvent.click(await screen.findByRole('button', { name: /Online now/ }));
    await waitFor(() => expect(calls.some((c) => c.url.pathname === '/api/v1/subscribers' && c.url.searchParams.get('online') === 'true')).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: /Owing/ }));
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('debtors') === 'true' && !c.url.searchParams.get('online'))).toBe(true));
  });

  it('filters by group, or by having none', async () => {
    const { calls } = stubApi(list(), ...base);
    renderScreen(<SubscribersScreen />);
    await screen.findByText('Ali Hassan');
    await screen.findByRole('option', { name: 'North tower' });
    fireEvent.change(screen.getByLabelText('Group'), { target: { value: 'g1' } });
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('groupId') === 'g1')).toBe(true));
    fireEvent.change(screen.getByLabelText('Group'), { target: { value: 'none' } });
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('ungrouped') === 'true')).toBe(true));
  });

  it('acts on the selected customers and reports the ones that were refused', async () => {
    const { calls } = stubApi(
      on('POST', /subscribers\/bulk$/, { body: { action: 'disable', requested: 2, succeeded: 1, failed: 1, results: [{ id: '11111111-1111-4111-8111-111111111111', username: 'ali.home', ok: true }, { id: '2', username: 'omar', ok: false, code: 'SUBSCRIBER_ONLINE' }] } }),
      list(),
      ...base,
    );
    renderScreen(<SubscribersScreen />);
    fireEvent.click(await screen.findByLabelText('Select Ali Hassan'));
    fireEvent.click(screen.getByLabelText('Select Omar Salih'));
    expect(screen.getByText('2 customers selected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Disable' }));
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false); // asks first
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Disable' }));
    expect(await screen.findByText('1 done, 1 refused.')).toBeTruthy();
    expect(screen.getByText('This subscriber is online. Disconnect them first.', { exact: false })).toBeTruthy();
    const post = calls.find((c) => c.init?.method === 'POST')!;
    expect(JSON.parse(post.init!.body as string)).toMatchObject({ action: 'disable', ids: ['11111111-1111-4111-8111-111111111111', '2'] });
    expect((post.init!.headers as Record<string, string>)['idempotency-key']).toBeTruthy();
    fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Close' }).at(-1)!);
    await waitFor(() => expect(screen.queryByText('2 customers selected')).toBeNull());
  });

  it('has an empty state', async () => {
    stubApi(list([]), ...base);
    renderScreen(<SubscribersScreen />);
    expect(await screen.findByText('No subscribers found.')).toBeTruthy();
  });

  it('adds a subscriber and shows the password once', async () => {
    const { calls } = stubApi(
      on('POST', /\/api\/v1\/subscribers$/, { status: 201, body: { subscriber: subscriber(), password: 'k7m2qx9a', activation: null } }),
      list(),
      ...base,
    );
    renderScreen(<SubscribersScreen />);
    await screen.findByText('Ali Hassan');
    fireEvent.click(screen.getAllByRole('button', { name: 'Add subscriber' })[0]!);
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Username'), { target: { value: 'Ali.Home' } });
    fireEvent.change(within(dialog).getByLabelText('Full name'), { target: { value: 'Ali Hassan' } });
    await within(dialog).findByRole('option', { name: 'Weekly' });
    fireEvent.change(within(dialog).getByLabelText('Plan'), { target: { value: 'p1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add subscriber' }));
    expect(await screen.findByText('k7m2qx9a')).toBeTruthy();
    const post = calls.find((c) => c.init?.method === 'POST')!;
    expect(JSON.parse(post.init!.body as string)).toMatchObject({ username: 'ali.home', fullName: 'Ali Hassan', planId: 'p1', activate: true });
    expect((post.init!.headers as Record<string, string>)['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('explains a username that is taken', async () => {
    stubApi(on('POST', /\/subscribers$/, { status: 409, body: { statusCode: 409, message: 'taken', code: 'SUBSCRIBER_USERNAME_TAKEN' } }), list(), ...base);
    renderScreen(<SubscribersScreen />);
    await screen.findByText('Ali Hassan');
    fireEvent.click(screen.getAllByRole('button', { name: 'Add subscriber' })[0]!);
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Username'), { target: { value: 'ali.home' } });
    fireEvent.change(within(dialog).getByLabelText('Full name'), { target: { value: 'Ali' } });
    await within(dialog).findByRole('option', { name: 'Weekly' });
    fireEvent.change(within(dialog).getByLabelText('Plan'), { target: { value: 'p1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add subscriber' }));
    expect(await screen.findByText('This username is already taken.')).toBeTruthy();
  });
});

describe('one subscriber', () => {
  const history: UsageHistory = {
    subscriberId: ID, username: 'ali.home', from: '2026-11-09', to: '2026-12-08',
    totals: { sessions: 3, seconds: 7200, inputOctets: 1024 ** 2 * 50, outputOctets: 1024 ** 3 * 3, averageBytesPerDay: 1024 ** 2 * 100, busiestDay: { day: '2026-12-01', bytes: 1024 ** 3 } },
    days: [{ day: '2026-12-01', sessions: 3, seconds: 7200, inputOctets: 1024 ** 2 * 50, outputOctets: 1024 ** 3 * 3 }],
  };
  const detail = (over = {}) => on('GET', new RegExp(`subscribers/${ID}$`), { body: subscriberDetail(over) });
  const extras = [
    on('GET', /usage-history$/, { body: history }),
    on('GET', /\/sessions$/, { body: { items: [{ id: 's1', startedAt: '2026-12-01T10:00:00Z', stoppedAt: '2026-12-01T12:00:00Z', seconds: 7200, inputOctets: 1024 ** 2 * 50, outputOctets: 1024 ** 3 * 3, ip: '10.0.0.5', mac: null, device: 'router-1', terminateCause: null }], nextCursor: null } }),
    on('GET', /\/ledger$/, { body: { balance: '0.00', items: [], nextCursor: null } }),
    on('GET', /\/api\/v1\/plans$/, { body: [plan(), plan({ id: 'p2', code: 'DAY', name: 'Daily' })] }),
  ];

  it('shows the account, the usage history and the sessions', async () => {
    stubApi(detail({ quota: { data: { capBytes: 1024 ** 3, usedBytes: 1024 ** 3 / 2, remainingBytes: 1024 ** 3 / 2 }, time: { capSeconds: null, usedSeconds: 0, remainingSeconds: null } } }), ...extras);
    renderScreen(<SubscriberDetailScreen id={ID} />);
    expect(await screen.findByRole('heading', { name: 'Ali Hassan' })).toBeTruthy();
    expect(screen.getByText('Data: 512 MB of 1 GB')).toBeTruthy();
    expect(await screen.findByText('router-1', { exact: false })).toBeTruthy();
    expect((await screen.findAllByText('3 GB')).length).toBeGreaterThan(0);
    expect(screen.getByRole('img', { name: 'Traffic per day' })).toBeTruthy();
  });

  it('renews with an idempotency key and refreshes', async () => {
    const { calls } = stubApi(on('POST', /renew$/, { status: 201, body: { subscriber: subscriber(), transactionId: 'tx1', total: '0.00', retailTotal: '1000.00' } }), detail(), ...extras);
    renderScreen(<SubscriberDetailScreen id={ID} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Renew' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Periods'), { target: { value: '2' } });
    fireEvent.change(within(dialog).getByLabelText('Paid how'), { target: { value: 'BALANCE' } });
    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Renew' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    const post = calls.find((c) => c.init?.method === 'POST')!;
    expect(post.url.pathname).toBe(`/api/v1/subscribers/${ID}/renew`);
    expect(JSON.parse(post.init!.body as string)).toEqual({ periods: 2, payWith: 'BALANCE', allowDebt: true });
    expect((post.init!.headers as Record<string, string>)['idempotency-key']).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('explains a balance that is too low', async () => {
    stubApi(on('POST', /renew$/, { status: 402, body: { statusCode: 402, message: 'x', code: 'SUBSCRIBER_BALANCE_INSUFFICIENT', available: '100.00', retailTotal: '1000.00' } }), detail(), ...extras);
    renderScreen(<SubscriberDetailScreen id={ID} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Renew' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Renew' }));
    expect(await screen.findByText(plain("The customer's balance is not enough (100 SDG available, 1,000 SDG needed)."))).toBeTruthy();
  });

  it('asks before disabling, and can enable a disabled one', async () => {
    const { calls } = stubApi(on('POST', /disable$/, { body: subscriber({ status: 'DISABLED' }) }), detail(), ...extras);
    renderScreen(<SubscriberDetailScreen id={ID} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Disable' }));
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Disable' }));
    await waitFor(() => expect(calls.some((c) => c.url.pathname.endsWith('/disable'))).toBe(true));
  });

  it('shows a debt suspension, and offers to refund only the latest renewal', async () => {
    const { calls } = stubApi(
      on('POST', /refund$/, { status: 201, body: { subscriber: subscriber() } }),
      detail({ status: 'DISABLED', disabledReason: 'DEBT', balance: '-300.00', renewals: [{ transactionId: 'tx9', at: '2026-12-01T10:00:00Z', amount: '1000.00', periods: 1, planCode: 'WEEK', expiresAt: '2026-12-08T10:00:00Z', createdBy: null }, { transactionId: 'tx8', at: '2026-11-24T10:00:00Z', amount: '1000.00', periods: 1, planCode: 'WEEK', expiresAt: null, createdBy: null }] }),
      ...extras,
    );
    renderScreen(<SubscriberDetailScreen id={ID} />);
    expect(await screen.findByText('Suspended for debt')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Refund' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Refund' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Refund' }));
    await waitFor(() => expect(calls.some((c) => c.url.pathname === `/api/v1/subscribers/${ID}/charges/tx9/refund`)).toBe(true));
  });

  it('works in Arabic with no missing text', async () => {
    stubApi(detail(), ...extras);
    renderScreen(<SubscriberDetailScreen id={ID} />, { locale: 'ar' });
    expect(await screen.findByRole('heading', { name: 'Ali Hassan' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'تجديد' })).toBeTruthy();
  });
});
