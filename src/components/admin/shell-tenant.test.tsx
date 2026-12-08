import { waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderScreen, SUPER } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { ScopeContext } from './auth';
import { ADMIN_NAV, Shell } from './shell';

const TENANTS = [
  { id: 'old', slug: 'old', name: 'Old Net', currency: 'SDG', status: 'ACTIVE', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'new', slug: 'new', name: 'New Net', currency: 'SDG', status: 'ACTIVE', createdAt: '2026-12-08T00:00:00.000Z' },
];

function show(tenantId: string | undefined) {
  const setTenantId = vi.fn();
  stubApi(on('GET', /\/tenants$/, { body: TENANTS }));
  renderScreen(
    <ScopeContext.Provider value={{ user: SUPER, tenantId, setTenantId, ready: !!tenantId }}>
      <Shell nav={ADMIN_NAV} namespace="Admin.nav"><p>page</p></Shell>
    </ScopeContext.Provider>,
    { user: SUPER },
  );
  return setTenantId;
}

describe('a super admin does not have to pick a provider first', () => {
  it('works in the newest provider, the one that just signed up, until another is chosen', async () => {
    const setTenantId = show(undefined);
    await waitFor(() => expect(setTenantId).toHaveBeenCalledWith('new'));
  });
  it('keeps a provider that was already chosen', async () => {
    const setTenantId = show('old');
    await new Promise((r) => setTimeout(r, 100));
    expect(setTenantId).not.toHaveBeenCalled();
  });
});
