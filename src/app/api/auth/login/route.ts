import { NextResponse } from 'next/server';
import { apiOrigin, cookieOptions, isSameSiteRequest, TOKEN_COOKIE } from '@/lib/server/session';

export async function POST(req: Request) {
  if (!isSameSiteRequest(req)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  const api = apiOrigin();
  if (!api) return NextResponse.json({ message: 'NEXT_PUBLIC_API_BASE_URL is not set' }, { status: 503 });
  let upstream: Response;
  try {
    upstream = await fetch(`${api}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: await req.text(),
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return NextResponse.json({ message: 'The service is not reachable' }, { status: 502 });
  }
  const data = (await upstream.json().catch(() => null)) as { accessToken?: string; expiresIn?: unknown; expiresAt?: unknown; user?: unknown; message?: unknown } | null;
  if (!upstream.ok || !data?.accessToken) {
    return NextResponse.json({ message: data?.message ?? 'Sign-in failed' }, { status: upstream.ok ? 502 : upstream.status });
  }
  // The token goes into the cookie and is never sent to the page.
  // `expiresAt` is not a secret: the page uses it to send the user back to sign-in when the token runs out.
  const expiresAt = typeof data.expiresAt === 'string' ? data.expiresAt : typeof data.expiresIn === 'number' ? new Date(Date.now() + data.expiresIn * 1000).toISOString() : null;
  const res = NextResponse.json({ user: data.user, expiresAt });
  res.cookies.set(TOKEN_COOKIE, data.accessToken, cookieOptions(data.expiresIn));
  res.headers.set('cache-control', 'no-store');
  return res;
}
