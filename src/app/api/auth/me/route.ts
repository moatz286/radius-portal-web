import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { apiOrigin, TOKEN_COOKIE } from '@/lib/server/session';

export async function GET() {
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  const api = apiOrigin();
  if (!token) return NextResponse.json({ message: 'Not signed in' }, { status: 401 });
  if (!api) return NextResponse.json({ message: 'NEXT_PUBLIC_API_BASE_URL is not set' }, { status: 503 });
  try {
    const upstream = await fetch(`${api}/auth/me`, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(20_000) });
    const body = await upstream.text();
    const res = new NextResponse(body, { status: upstream.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    // A token the API no longer accepts is dropped, so the page goes to the sign-in screen.
    if (upstream.status === 401) res.cookies.set(TOKEN_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 0 });
    return res;
  } catch {
    return NextResponse.json({ message: 'The service is not reachable' }, { status: 502 });
  }
}
