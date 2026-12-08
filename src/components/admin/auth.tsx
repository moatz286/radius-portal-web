'use client';

import { QueryCache, QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getMe, signOut } from '@/lib/admin-api';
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
/** When the sign-in runs out (not a secret), so the page can send the user back to sign-in at that moment. */
export const EXPIRES_KEY = 'rb_expires';
/** Set when the user was sent to sign-in because the session ended, so the sign-in page can say so. */
export const EXPIRED_FLAG = 'rb_expired';

const store = {
  get: (k: string) => {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v === null) sessionStorage.removeItem(k);
      else sessionStorage.setItem(k, v);
    } catch {
      /* private mode: the notice is just not shown */
    }
  },
};
export const rememberExpiry = (expiresAt: string | null) => store.set(EXPIRES_KEY, expiresAt);
export const takeExpiredFlag = () => {
  const v = store.get(EXPIRED_FLAG);
  if (v) store.set(EXPIRED_FLAG, null);
  return !!v;
};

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

  const qc = useQueryClient();
  const user = me.data;
  const hadUser = useRef(false);
  useEffect(() => {
    if (user) hadUser.current = true;
  }, [user]);
  const signedOut = me.error instanceof ApiError && me.error.status === 401;
  const wrongRole = !!user && !roles.includes(user.role);
  useEffect(() => {
    if (signedOut) {
      // Someone who was signed in and now is not: the session ran out (or was revoked), so say so.
      if (hadUser.current) store.set(EXPIRED_FLAG, '1');
      router.replace('/login');
    } else if (wrongRole && user) router.replace(homeFor(user.role));
  }, [signedOut, wrongRole, user, router]);

  // There is no refresh token: when the token runs out the user signs in again, at that moment, not at the next click.
  const signedIn = !!user;
  useEffect(() => {
    if (!signedIn) return;
    const at = Date.parse(store.get(EXPIRES_KEY) ?? '');
    if (Number.isNaN(at)) return;
    const end = () => {
      store.set(EXPIRED_FLAG, '1');
      store.set(EXPIRES_KEY, null);
      void signOut().catch(() => undefined); // drops the cookie
      qc.clear();
      router.replace('/login');
    };
    const wait = at - Date.now();
    if (wait <= 0) {
      end();
      return;
    }
    const id = setTimeout(end, Math.min(wait, 2_000_000_000));
    return () => clearTimeout(id);
  }, [signedIn, qc, router]);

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

/**
 * Forgets what the browser kept about the signed-in user, for sign-out. The cached data is not cleared here: the
 * caller loads the sign-in page afresh, which drops it all. Clearing it while the screens are still mounted made
 * them ask who is signed in again, get a 401 and redirect, and the screen flashed in a loop.
 */
export function useResetSession() {
  return () => {
    store.set(TENANT_KEY, null);
    store.set(EXPIRES_KEY, null);
  };
}
