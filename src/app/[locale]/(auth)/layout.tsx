import type { ReactNode } from 'react';
import { AppProviders } from '@/components/admin/auth';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <AppProviders>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">{children}</div>
    </AppProviders>
  );
}
