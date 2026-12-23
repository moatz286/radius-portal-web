import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { PlatformPricing } from '@/components/portal/platform-pricing';
import { PlatformTiersScreen } from './platform-tiers';

const tier = { code: 'P100', nameAr: 'خطة 100', nameEn: 'Plan 100', subscribers: 100, servers: 1, cards: 5000, giftSubscribers: 10, giftCards: 500, price: '50000', isActive: true };

describe('platform packages', () => {
  it('lets the owner change a price', async () => {
    const { calls } = stubApi(on('GET', /platform\/tiers\/all$/, { body: [tier] }), on('PUT', /platform\/tiers\/P100$/, { body: tier }));
    renderScreen(<PlatformTiersScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Monthly price (SDG)'), { target: { value: '٦٥٠٠٠' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PUT')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'PUT')!.init!.body as string)).toMatchObject({ price: 65000, subscribers: 100, isActive: true });
  });

  it('does not let a new package replace one with the same code', async () => {
    stubApi(on('GET', /platform\/tiers\/all$/, { body: [tier] }));
    renderScreen(<PlatformTiersScreen />);
    await screen.findByText('Plan 100');
    fireEvent.click(screen.getByRole('button', { name: 'Add a package' }));
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'p100' } });
    expect(screen.getByText('A package with this code already exists.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the public the price the API gives', async () => {
    stubApi(on('GET', /platform\/tiers$/, { body: [{ ...tier, price: '61000' }] }));
    renderScreen(<PlatformPricing />);
    expect(await screen.findByText('61,000 SDG')).toBeTruthy();
  });
});
