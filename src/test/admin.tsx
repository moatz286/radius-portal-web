import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import ar from '../../messages/ar.json';
import en from '../../messages/en.json';
import { ScopeContext, type Scope } from '@/components/admin/auth';
import type { AuthUser } from '@/lib/admin-types';

export const ADMIN: AuthUser = { id: 'u1', tenantId: 't1', resellerId: null, role: 'TENANT_ADMIN', email: 'admin@shop.test', locale: 'ar' };
export const RESELLER: AuthUser = { id: 'u2', tenantId: 't1', resellerId: 'r1', role: 'RESELLER', email: 'cashier@shop.test', locale: 'ar' };
export const SUPER: AuthUser = { id: 'u0', tenantId: null, resellerId: null, role: 'SUPER_ADMIN', email: 'root@platform.test', locale: 'en' };

/**
 * Renders a screen as signed in. A message that is missing from a language fails the test, so no screen can show a raw key.
 */
export function renderScreen(ui: ReactElement, opts: { locale?: 'en' | 'ar'; user?: AuthUser; tenantId?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const user = opts.user ?? ADMIN;
  const scope: Scope = { user, tenantId: opts.tenantId, setTenantId: () => undefined, ready: user.role !== 'SUPER_ADMIN' || !!opts.tenantId };
  const locale = opts.locale ?? 'en';
  const utils = render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider
        locale={locale}
        messages={locale === 'en' ? en : ar}
        timeZone="Africa/Khartoum"
        onError={(e) => {
          throw e;
        }}
      >
        <ScopeContext.Provider value={scope}>{ui}</ScopeContext.Provider>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return { ...utils, client };
}
