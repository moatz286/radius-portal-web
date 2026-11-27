'use client';

import { QueryCache, QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getMe } from '@/lib/admin-api';
import { ApiError } from '@/lib/api-client';
import type { AuthUser, Role } from '@/lib/admin-types';
import { ErrorState, LoadingBlock } from '@/components/ui/states';

export interface Scope {
  user: AuthUser;
  /** The tenant a super admin has chosen to work in; undefined for everyone else, whose own tenant the API uses. */
  tenantId: string | undefined;
  setTenantId: (id: string | undefined) => void;
  /** True when calls that need a tenant can run: always, except for a super admin who has not chosen one. */
  ready: boolean;
}

export const ScopeContext = createContext<Scope | null>(null);
const TENANT_KEY = 'rb_tenant';

/** The page a role starts on. */
export const homeFor = (role: Role) => (role === 'RESELLER' ? '/pos/sell' : '/dashboard');

function makeClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      // A token the API stopped accepting: ask who we are again, so the guard sends the user to sign in.
      onError: (e, query) => {
        if (e instanceof ApiError && e.status === 401 && query.queryKey[0] !== 'me') void client.invalidateQueries({ queryKey: ['me'] });
      },
    }),
    defaultOptions: { queries: { retry: (n, e) => !(e instanceof ApiError && e.status < 500 && e.status !== 0) && n < 1, refetchOnWindowFocus: false } },
  });
  return client;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [client] = useState(makeClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** Who is signed in, or null when nobody is. Used by the sign-in page too. */
export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: getMe, retry: false, staleTime: 5 * 60_000 });
}

/**
 * Keeps the screens below it for signed-in users of the given roles. This is for the person's benefit: it sends
 * them to the right place and hides what they cannot use. The API checks every call itself.
 */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  // Nothing renders from this until the user is known (in the browser), so reading the browser's storage here is safe.
  const [tenantId, setTenant] = useState<string | undefined>(() => {
    try {
      return sessionStorage.getItem(TENANT_KEY) ?? undefined;
    } catch {
      return undefined; // on the server, or storage is blocked: the choice just is not remembered
    }
  });
  const setTenantId = useCallback((id: string | undefined) => {
    setTenant(id);
    try {
      if (id) sessionStorage.setItem(TENANT_KEY, id);
      else sessionStorage.removeItem(TENANT_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const user = me.data;
  const signedOut = me.error instanceof ApiError && me.error.status === 401;
  const wrongRole = !!user && !roles.includes(user.role);
  useEffect(() => {
    if (signedOut) router.replace('/login');
    else if (wrongRole && user) router.replace(homeFor(user.role));
  }, [signedOut, wrongRole, user, router]);

  const value = useMemo<Scope | null>(
    () => (user ? { user, tenantId: user.role === 'SUPER_ADMIN' ? tenantId : undefined, setTenantId, ready: user.role !== 'SUPER_ADMIN' || !!tenantId } : null),
    [user, tenantId, setTenantId],
  );

  if (me.isPending || signedOut || wrongRole) return <div className="p-4"><LoadingBlock /></div>;
  if (me.error || !value) return <div className="p-4"><ErrorState error={me.error} onRetry={() => void me.refetch()} /></div>;
  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>;
}

export function useScope(): Scope {
  const s = useContext(ScopeContext);
  if (!s) throw new Error('useScope must be used inside RequireRole');
  return s;
}

/** Clears everything cached about the signed-in user, for sign-out. */
export function useResetSession() {
  const qc = useQueryClient();
  return () => {
    qc.clear();
    try {
      sessionStorage.removeItem(TENANT_KEY);
    } catch {
      /* ignore */
    }
  };
}
