import type { ReactNode } from 'react';
import { AppProviders, RequireRole } from '@/components/admin/auth';
import { POS_NAV, Shell } from '@/components/admin/shell';

/** The cashier's screens. Only a reseller account sells: the API refuses a sale from anyone else. */
export default function PosLayout({ children }: { children: ReactNode }) {
  return (
    <AppProviders>
      <RequireRole roles={['RESELLER', 'TENANT_ADMIN', 'SUPER_ADMIN']}>
        <Shell nav={POS_NAV} namespace="Pos.nav">
          {children}
        </Shell>
      </RequireRole>
    </AppProviders>
  );
}
