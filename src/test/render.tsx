import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { vi } from 'vitest';
import ar from '../../messages/ar.json';
import en from '../../messages/en.json';

/** Renders a component the way the app does: translations and a query client around it. */
export function renderPortal(ui: ReactElement, locale: 'en' | 'ar' = 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : ar} timeZone="Africa/Khartoum">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

type Reply = { status?: number; body?: unknown; /** A reply that is not JSON, such as a CSV file */ raw?: string; headers?: Record<string, string> };
export type Route = (url: URL, init: RequestInit | undefined) => Reply | undefined;

/** Replaces fetch with a function that answers from `routes`; records every call. */
export function stubApi(...routes: Route[]) {
  const calls: { url: URL; init?: RequestInit }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'https://portal.test');
    calls.push({ url, init });
    for (const route of routes) {
      const reply = route(url, init);
      if (reply) return new Response(reply.raw !== undefined ? reply.raw : reply.body === undefined ? null : JSON.stringify(reply.body), { status: reply.status ?? 200, headers: reply.headers });
    }
    return new Response(JSON.stringify({ message: 'No such route in the test' }), { status: 404 });
  });
  vi.stubGlobal('fetch', fn);
  return { calls, fn };
}

export const on = (method: string, path: RegExp, reply: Reply | ((url: URL, init?: RequestInit) => Reply)): Route => (url, init) =>
  (init?.method ?? 'GET') === method && path.test(url.pathname) ? (typeof reply === 'function' ? reply(url, init) : reply) : undefined;
