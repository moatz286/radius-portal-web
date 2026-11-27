import { NextResponse } from 'next/server';
import { isSameSiteRequest, TOKEN_COOKIE } from '@/lib/server/session';

export async function POST(req: Request) {
  if (!isSameSiteRequest(req)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(TOKEN_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 0 });
  return res;
}
