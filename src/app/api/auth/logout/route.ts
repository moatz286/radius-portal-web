import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { apiOrigin, isSameSiteRequest, OWNER_COOKIE, TOKEN_COOKIE } from '@/lib/server/session';

/**
 * Signs out: asks the API to revoke the token (so it stops working everywhere, not just in this browser), then
 * drops the cookie. If the API cannot be reached the cookie is still dropped, so this browser is signed out.
 */
export async function POST(req: Request) {
  if (!isSameSiteRequest(req)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  const api = apiOrigin();
  if (token && api) {
    try {
      await fetch(`${api}/auth/logout`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    } catch {
      /* the cookie is dropped below either way */
    }
  }
  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(TOKEN_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 0 });
  // Signing out while working as a provider also drops the owner's saved sign-in: the whole thing ends.
  res.cookies.set(OWNER_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 0 });
  return res;
}
