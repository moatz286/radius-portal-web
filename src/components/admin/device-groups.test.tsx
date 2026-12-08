import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { DeviceGroupsCard } from './device-groups';

const tower = { id: 'g1', name: 'North tower', notes: null, devices: 3, createdAt: '2026-12-01T00:00:00Z' };

describe('router groups', () => {
  it('lists groups with their router counts and adds one', async () => {
    const { calls } = stubApi(on('GET', /nas-groups$/, { body: [tower] }), on('POST', /nas-groups$/, { body: tower }));
    renderScreen(<DeviceGroupsCard />);
    expect(await screen.findByText('North tower')).toBeTruthy();
    expect(screen.getByText(/3 routers/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('New group'), { target: { value: 'South tower' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add group' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toMatchObject({ name: 'South tower' });
  });

  it('renames one, and asks before deleting', async () => {
    const { calls } = stubApi(on('GET', /nas-groups$/, { body: [tower] }), on('PATCH', /nas-groups\/g1$/, { body: tower }), on('DELETE', /nas-groups\/g1$/, { body: { deleted: true, released: 3 } }));
    renderScreen(<DeviceGroupsCard />);
    await screen.findByText('North tower');
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Tower 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(true));
  });
});
