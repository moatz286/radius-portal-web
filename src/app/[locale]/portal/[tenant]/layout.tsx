import { Suspense, type ReactNode } from 'react';
import { PortalHeader } from '@/components/portal/portal-header';
import { Providers } from '@/components/portal/providers';

/**
 * The customer-facing shell. It never reads the tenant, so it is part of the static shell; the page
 * content streams in behind its own Suspense boundary.
 */
export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <Providers>
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 pb-12">
        <Suspense fallback={<div className="h-16" />}>
          <PortalHeader />
        </Suspense>
        <main className="flex flex-1 flex-col gap-5">{children}</main>
      </div>
    </Providers>
  );
}
