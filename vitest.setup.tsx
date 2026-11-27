import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

process.env.NEXT_PUBLIC_API_BASE_URL = 'https://api.test';

// next-intl's navigation needs a running Next.js. Tests get plain links and a router that records where it was sent
// (a test file can still mock this module itself to do something different).
vi.mock('@/i18n/navigation', async () => {
  const { push } = await import('@/test/mocks');
  return {
    Link: ({ href, children, lang }: { href: string; locale?: string; lang?: string; children: React.ReactNode }) => <a href={href} lang={lang}>{children}</a>,
    useRouter: () => ({ push, replace: push }),
    usePathname: () => '/dashboard',
    redirect: () => undefined,
    getPathname: () => '/',
  };
});

// React Testing Library only cleans up on its own when the test runner exposes `afterEach` globally.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
