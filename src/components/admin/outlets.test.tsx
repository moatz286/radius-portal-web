import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Outlet } from '@/lib/admin-types';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { OutletsScreen } from './outlets';

const shop: Outlet = {
  id: 'o1', name: 'Corner shop', phone: '0912345678', address: 'Omdurman', notes: null, resellerId: null, isActive: true, createdAt: '2026-12-01T00:00:00Z',
  stats: { batches: 2, cards: 100, unused: 70, used: 30, handedValue: '10000.00', usedValue: '3000.00' },
};

describe('sales points', () => {
  it('lists them with how many cards were used, and turns one off', async () => {
    const { calls } = stubApi(on('GET', /outlets$/, { body: [shop] }), on('PATCH', /outlets\/o1$/, { body: { ...shop, isActive: false } }));
    renderScreen(<OutletsScreen />);
    expect(await screen.findByText('Corner shop')).toBeTruthy();
    expect(screen.getByText('100')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'PATCH')!.init!.body as string)).toEqual({ isActive: false });
  });

  it('adds one', async () => {
    const { calls } = stubApi(on('GET', /outlets$/, { body: [] }), on('POST', /outlets$/, { body: shop }));
    renderScreen(<OutletsScreen />);
    await screen.findByText('No sales points yet');
    fireEvent.click(screen.getAllByRole('button', { name: 'New sales point' })[0]!);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Corner shop' } });
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '٠٩١٢٣٤٥٦٧٨' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toMatchObject({ name: 'Corner shop', phone: '0912345678' });
  });

  it('asks before deleting, then deletes', async () => {
    const { calls } = stubApi(on('GET', /outlets$/, { body: [shop] }), on('DELETE', /outlets\/o1$/, { body: { deleted: true, releasedBatches: 2 } }));
    renderScreen(<OutletsScreen />);
    await screen.findByText('Corner shop');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(true));
  });
});
