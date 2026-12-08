import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { apiOrigin, isSameSiteRequest, TOKEN_COOKIE } from '@/lib/server/session';

/**
 * Forwards a signed-in user's call to the billing API with their token. Only the paths the admin and
 * point-of-sale screens use are forwarded; sign-in and sign-out have their own handlers.
 */
const ALLOWED = /^(tenants|plans|vouchers|voucher-batches|payments\/(receipts|settings)|sessions|reports|nas|resellers|users|auth\/change-password|wallet|transactions|pos\/(sales|shifts)|sales|subscribers|subscriber-groups|addons|settings|staff-roles|messages|signup-requests|limits|billing|provider-invoices|platform)(\/|$)/;
const PASS_REQUEST_HEADERS = ['content-type', 'idempotency-key', 'accept'];
const PASS_RESPONSE_HEADERS = ['content-type', 'content-disposition', 'cache-control'];

async function forward(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  if (!isSameSiteRequest(req)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  const { path } = await ctx.params;
  const target = path.map(decodeURIComponent).join('/');
  if (path.some((p) => p === '..' || p === '.' || p === '') || !ALLOWED.test(target)) return NextResponse.json({ message: 'Not found' }, { status: 404 });
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  if (!token) return NextResponse.json({ message: 'Not signed in' }, { status: 401 });
  const api = apiOrigin();
  if (!api) return NextResponse.json({ message: 'NEXT_PUBLIC_API_BASE_URL is not set' }, { status: 503 });

  const headers = new Headers({ authorization: `Bearer ${token}` });
  for (const h of PASS_REQUEST_HEADERS) {
    const v = req.headers.get(h);
    if (v) headers.set(h, v);
  }
  const hasBody = !['GET', 'HEAD'].includes(req.method);
  let upstream: Response;
  try {
    upstream = await fetch(`${api}/${path.map(encodeURIComponent).join('/')}${new URL(req.url).search}`, {
      method: req.method,
      headers,
      body: hasBody ? await req.arrayBuffer() : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    return NextResponse.json({ message: 'The service is not reachable' }, { status: 502 });
  }
  const out = new Headers({ 'cache-control': 'private, no-store' });
  for (const h of PASS_RESPONSE_HEADERS) {
    const v = upstream.headers.get(h);
    if (v && h !== 'cache-control') out.set(h, v);
  }
  return new NextResponse(upstream.status === 204 ? null : upstream.body, { status: upstream.status, headers: out });
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
