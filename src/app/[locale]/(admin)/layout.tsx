import type { ReactNode } from 'react';
import { AppProviders, RequireRole } from '@/components/admin/auth';
import { ADMIN_NAV, Shell } from '@/components/admin/shell';

/** The provider's back office. Sign-in is checked in the browser to route people sensibly; the API enforces access on every call. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AppProviders>
      <RequireRole roles={['SUPER_ADMIN', 'TENANT_ADMIN']}>
        <Shell nav={ADMIN_NAV} namespace="Admin.nav">
          {children}
        </Shell>
      </RequireRole>
    </AppProviders>
  );
}
