import type { ReactNode } from 'react';
import { Providers } from '@/components/portal/providers';

/** The public home page uses the full width; each section sets its own container. */
export default function HomeLayout({ children }: { children: ReactNode }) {
  return (
    <Providers>
      <div className="flex flex-1 flex-col">{children}</div>
    </Providers>
  );
}
