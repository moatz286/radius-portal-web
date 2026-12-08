import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ProviderPayment } from '@/lib/admin-types';
import { ADMIN, renderScreen, SUPER } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { ADMIN_NAV, Shell } from './shell';
import { MyPayments } from './provider-payments';

const pay = (over: Partial<ProviderPayment>): ProviderPayment => ({
  id: 'p1', tenantId: 't1', tenant: { name: 'Shop', slug: 'shop' }, invoiceId: 'i1', invoice: null, amount: '50000.00', reference: 'TX-1', note: null,
  status: 'PENDING', rejectReason: null, createdAt: '2026-12-08T10:00:00Z', decidedAt: null, imageUrl: '/x', ...over,
});

beforeEach(() => window.localStorage.clear());

describe('menu counters and payment notices', () => {
  it('shows the owner how many provider payments wait for review', async () => {
    stubApi(on('GET', /billing\/payments/, { body: [pay({ id: 'a' }), pay({ id: 'b', reference: 'TX-2' })] }), on('GET', /tenants$/, { body: [] }));
    renderScreen(<Shell nav={ADMIN_NAV} namespace="Admin.nav"><p>page</p></Shell>, { user: SUPER });
    expect(await screen.findByLabelText('2 items need you')).toBeTruthy();
  });

  it('tells a provider its payment was refused and why, and clears the counter once acknowledged', async () => {
    const refused = pay({ status: 'REJECTED', rejectReason: 'Amount does not match', decidedAt: '2026-12-08T12:00:00Z' });
    stubApi(on('GET', /billing\/payments/, { body: [refused] }));
    renderScreen(
      <>
        <Shell nav={ADMIN_NAV} namespace="Admin.nav"><p>page</p></Shell>
        <MyPayments />
      </>,
      { user: ADMIN },
    );
    expect(await screen.findByText('Your payment TX-1 was refused: Amount does not match')).toBeTruthy();
    expect(screen.getByLabelText('1 item needs you')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(screen.queryByLabelText('1 item needs you')).toBeNull());
    expect(screen.queryByText(/was refused/)).toBeNull();
  });
});
