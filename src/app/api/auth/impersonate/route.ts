import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { apiOrigin, cookieOptions, isSameSiteRequest, OWNER_COOKIE, TOKEN_COOKIE } from '@/lib/server/session';

/**
 * The platform owner starts working as a provider: the API gives a short-lived token, which replaces the session cookie;
 * the owner's own token is kept in a second httpOnly cookie so Exit can restore it. Neither token reaches the page.
 */
export async function POST(req: Request) {
  if (!isSameSiteRequest(req)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  const jar = await cookies();
  const token = jar.get(TOKEN_COOKIE)?.value;
  const api = apiOrigin();
  if (!token) return NextResponse.json({ message: 'Not signed in' }, { status: 401 });
  if (!api) return NextResponse.json({ message: 'NEXT_PUBLIC_API_BASE_URL is not set' }, { status: 503 });
  const input = (await req.json().catch(() => null)) as { tenantId?: unknown; userId?: unknown; reason?: unknown; allowChanges?: unknown } | null;
  if (!input || typeof input.tenantId !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.tenantId)) return NextResponse.json({ message: 'Invalid request' }, { status: 400 });
  let upstream: Response;
  try {
    upstream = await fetch(`${api}/tenants/${input.tenantId}/impersonate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ reason: input.reason, userId: input.userId, allowChanges: input.allowChanges }),
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return NextResponse.json({ message: 'The service is not reachable' }, { status: 502 });
  }
  const data = (await upstream.json().catch(() => null)) as { accessToken?: string; expiresIn?: unknown; expiresAt?: unknown; user?: unknown; message?: unknown } | null;
  if (!upstream.ok || !data?.accessToken) return NextResponse.json({ message: data?.message ?? 'Could not start' }, { status: upstream.ok ? 502 : upstream.status });
  const res = NextResponse.json({ user: data.user, expiresAt: data.expiresAt ?? null });
  // Keep the owner's own token only if it is not already an impersonation: the API refuses chaining anyway.
  res.cookies.set(OWNER_COOKIE, token, cookieOptions(data.expiresIn));
  res.cookies.set(TOKEN_COOKIE, data.accessToken, cookieOptions(data.expiresIn));
  res.headers.set('cache-control', 'no-store');
  return res;
}
