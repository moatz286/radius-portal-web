import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { apiOrigin, cookieOptions, isSameSiteRequest, OWNER_COOKIE, TOKEN_COOKIE } from '@/lib/server/session';

/** Ends the session as the provider: its token is revoked and the owner's own sign-in comes back. */
export async function POST(req: Request) {
  if (!isSameSiteRequest(req)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  const jar = await cookies();
  const current = jar.get(TOKEN_COOKIE)?.value;
  const owner = jar.get(OWNER_COOKIE)?.value;
  const api = apiOrigin();
  if (current && api) {
    try {
      await fetch(`${api}/auth/logout`, { method: 'POST', headers: { authorization: `Bearer ${current}` }, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    } catch {
      /* it expires on its own within 30 minutes */
    }
  }
  const res = NextResponse.json({ restored: Boolean(owner) });
  const gone = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/', maxAge: 0 };
  if (owner) res.cookies.set(TOKEN_COOKIE, owner, cookieOptions(undefined));
  else res.cookies.set(TOKEN_COOKIE, '', gone);
  res.cookies.set(OWNER_COOKIE, '', gone);
  res.headers.set('cache-control', 'no-store');
  return res;
}
