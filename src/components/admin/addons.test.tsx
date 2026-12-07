import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AddOn } from '@/lib/admin-types';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { AddOnsScreen } from './addons';

const pack: AddOn = { id: 'a1', code: 'GB5', name: '5 GB pack', price: '500.00', extraMiB: 5120, extraSeconds: null, isActive: true };

describe('add-ons', () => {
  it('lists add-ons and turns one off', async () => {
    const { calls } = stubApi(on('GET', /addons$/, { body: [pack] }), on('PATCH', /addons\/a1$/, { body: { ...pack, isActive: false } }));
    renderScreen(<AddOnsScreen />);
    expect(await screen.findByText('5 GB pack')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'PATCH')!.init!.body as string)).toEqual({ isActive: false });
  });

  it('creates an add-on from GB and hours', async () => {
    const { calls } = stubApi(on('GET', /addons$/, { body: [] }), on('POST', /addons$/, { body: pack }));
    renderScreen(<AddOnsScreen />);
    await screen.findByText('No add-ons yet');
    fireEvent.click(screen.getAllByRole('button', { name: 'New add-on' })[0]!);
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'GB5' } });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '5 GB pack' } });
    fireEvent.change(screen.getByLabelText(/Price/), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText('Extra data (GB)'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toMatchObject({ code: 'GB5', price: '500', extraMiB: 5120, extraSeconds: null });
  });
});
