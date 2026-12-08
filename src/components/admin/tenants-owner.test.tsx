import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Tenant } from '@/lib/admin-types';
import { renderScreen, SUPER } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { TenantsScreen } from './tenants';

const tenant: Tenant = { id: 't1', slug: 'shop', name: 'Shop ISP', currency: 'SDG', status: 'ACTIVE', ownerId: 'u0', createdAt: '2026-11-01T00:00:00Z' };

describe('moving and deleting a provider', () => {
  it('moves it to another platform owner, leaving yourself out of the choices', async () => {
    const { calls } = stubApi(
      on('GET', /\/tenants$/, { body: [tenant] }),
      on('GET', /tenants\/owners$/, { body: [{ id: 'u0', email: 'root@platform.test' }, { id: 'u9', email: 'second@platform.test' }] }),
      on('PATCH', /tenants\/t1$/, { body: tenant }),
    );
    renderScreen(<TenantsScreen />, { user: SUPER });
    await screen.findByText('Shop ISP');
    fireEvent.click(screen.getByRole('button', { name: 'Move to another owner' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('option', { name: 'second@platform.test' })).toBeTruthy();
    expect(within(dialog).queryByRole('option', { name: 'root@platform.test' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'PATCH')!.init!.body as string)).toEqual({ ownerId: 'u9' });
  });

  it('deletes after a warning, and explains when the provider has been used', async () => {
    const { calls } = stubApi(
      on('GET', /\/tenants$/, { body: [tenant] }),
      on('DELETE', /tenants\/t1$/, { status: 409, body: { statusCode: 409, message: 'x', code: 'TENANT_NOT_EMPTY' } }),
    );
    renderScreen(<TenantsScreen />, { user: SUPER });
    await screen.findByText('Shop ISP');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/cannot be undone/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete provider' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(true));
    expect(await within(dialog).findByText(/cannot be deleted\. Suspend it instead/)).toBeTruthy();
  });
});
