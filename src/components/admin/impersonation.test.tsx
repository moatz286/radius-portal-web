import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Tenant } from '@/lib/admin-types';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { ImpersonateModal, ImpersonationBanner } from './impersonation';

const user = { id: 'u1', tenantId: 't1', resellerId: null, role: 'TENANT_ADMIN', email: 'admin@isp.test', locale: 'en', impersonatedBy: 'o1', readOnly: true } as const;
const tn = { id: '11111111-1111-4111-8111-111111111111', name: 'Isp A', slug: 'a', currency: 'SDG', status: 'ACTIVE', createdAt: '2026-01-01T00:00:00Z' } as unknown as Tenant;

describe('working as a provider', () => {
  it('shows nothing for an ordinary session and a read-only banner while impersonating', () => {
    const { unmount } = renderScreen(<ImpersonationBanner user={{ ...user, impersonatedBy: undefined }} />);
    expect(screen.queryByRole('alert')).toBeNull();
    unmount();
    renderScreen(<ImpersonationBanner user={user} />);
    expect(screen.getByRole('alert').textContent).toContain('read-only');
    expect(screen.getByRole('button', { name: 'Exit' })).toBeTruthy();
  });

  it('needs a reason, and asks for read-only unless changes are ticked', async () => {
    const { calls } = stubApi(on('GET', /users/, { body: [{ id: 'r1', email: 'staff@isp.test', role: 'TENANT_ADMIN', tenantId: tn.id, resellerId: null, locale: 'en', isActive: true, lastLoginAt: null }] }), on('POST', /api\/auth\/impersonate$/, { body: { user, expiresAt: null } }));
    renderScreen(<ImpersonateModal tn={tn} onClose={() => {}} />);
    const start = screen.getByRole('button', { name: 'Start' }) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Reason (shown to the provider)'), { target: { value: 'Customer reported a problem' } });
    fireEvent.click(start);
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toEqual({ tenantId: tn.id, reason: 'Customer reported a problem', allowChanges: false });
  });

  it('can pick a staff member to work as', async () => {
    const { calls } = stubApi(on('GET', /users/, { body: [{ id: 'r1', email: 'staff@isp.test', role: 'TENANT_ADMIN', tenantId: tn.id, resellerId: null, locale: 'en', isActive: true, lastLoginAt: null }, { id: 'r2', email: 'off@isp.test', role: 'RESELLER', tenantId: tn.id, resellerId: 'x', locale: 'en', isActive: false, lastLoginAt: null }] }), on('POST', /api\/auth\/impersonate$/, { body: { user, expiresAt: null } }));
    renderScreen(<ImpersonateModal tn={tn} onClose={() => {}} />);
    await screen.findByRole('option', { name: 'staff@isp.test (TENANT_ADMIN)' });
    expect(screen.queryByRole('option', { name: /off@isp.test/ })).toBeNull();
    fireEvent.change(screen.getByLabelText('Work as'), { target: { value: 'r1' } });
    fireEvent.change(screen.getByLabelText('Reason (shown to the provider)'), { target: { value: 'Check staff view' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string)).toMatchObject({ userId: 'r1' });
  });
});
