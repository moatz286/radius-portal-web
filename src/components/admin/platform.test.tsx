import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN, renderScreen, SUPER } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import type { PlatformOverview } from '@/lib/admin-types';
import { PlatformScreen } from './platform';

const devices = (o: Partial<PlatformOverview['providers'][0]['devices']> = {}) => ({ total: 0, online: 0, degraded: 0, offline: 0, unknown: 0, disabled: 0, openSessions: 0, ...o });
const OVERVIEW: PlatformOverview = {
  generatedAt: '2026-12-08T12:00:00.000Z',
  totals: { providers: 2, active: 1, suspended: 1, overdue: 1, owing: '80000.00', subscribers: 12 },
  health: {
    database: { status: 'up', ms: 4 },
    redis: { status: 'down', ms: null },
    devices: devices({ total: 3, online: 2, offline: 1 }),
    backlog: { commandsPending: 2, oldestCommandSeconds: 400, commandsFailed24h: 0, messagesPending: 0, messagesFailed24h: 1, receiptsPending: 3, callbacksRejected24h: 0 },
  },
  providers: [
    { id: 'p1', name: 'Blue Net', slug: 'blue-net', status: 'ACTIVE', createdAt: '2026-12-01T00:00:00.000Z', tier: 'P100', price: '50000.00', suspendedForDebt: false, owing: '0.00', overdue: false, subscribers: { used: 7, limit: 100 }, servers: { used: 1, limit: 2 }, devices: devices({ total: 2, online: 2 }) },
    { id: 'p2', name: 'Red Net', slug: 'red-net', status: 'SUSPENDED', createdAt: '2026-12-02T00:00:00.000Z', tier: 'P150', price: '80000.00', suspendedForDebt: true, owing: '80000.00', overdue: true, subscribers: { used: 5, limit: null }, servers: { used: 0, limit: 2 }, devices: devices({ total: 1, offline: 1 }) },
  ],
};

describe('platform page', () => {
  it('shows the platform owner the system health and every provider with what it owes', async () => {
    stubApi(on('GET', /platform\/overview$/, { body: OVERVIEW }));
    renderScreen(<PlatformScreen />, { user: SUPER });
    expect(await screen.findByText('System health')).toBeTruthy();
    expect(screen.getByText('Not responding')).toBeTruthy(); // Redis is down
    expect(screen.getByText('2 of 3 online')).toBeTruthy();
    expect(screen.getByText('Blue Net')).toBeTruthy();
    const red = screen.getByText('Red Net').closest('li')!;
    expect(within(red).getByText('Suspended for non-payment')).toBeTruthy();
    expect(within(red).getByText(/Overdue/)).toBeTruthy();
    expect(within(red).getByText('5 / no limit')).toBeTruthy();
    // the options a provider never sees wait for a provider to be chosen
    expect(screen.getByText('Provider options')).toBeTruthy();
  });
  it('is for the platform owner only', () => {
    const { calls } = stubApi();
    renderScreen(<PlatformScreen />, { user: ADMIN });
    expect(screen.queryByText('System health')).toBeNull();
    expect(calls.some((c) => c.url.pathname.includes('platform'))).toBe(false);
  });
  it('shows an error state when the overview cannot load', async () => {
    stubApi(on('GET', /platform\/overview$/, { status: 500, body: {} }));
    renderScreen(<PlatformScreen />, { user: SUPER });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
