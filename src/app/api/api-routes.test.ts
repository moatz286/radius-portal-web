// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const jar = new Map<string, string>();
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined) }) }));

import { POST as login } from './auth/login/route';
import { POST as logout } from './auth/logout/route';
import { GET as me } from './auth/me/route';
import { GET as proxyGet, POST as proxyPost } from './v1/[...path]/route';
import { TOKEN_COOKIE } from '@/lib/server/session';

const ctx = (...path: string[]) => ({ params: Promise.resolve({ path }) });
const app = (path: string, init: RequestInit = {}) => new Request(`https://portal.test${path}`, { ...init, headers: { 'x-portal-request': '1', host: 'portal.test', ...(init.headers as object) } });

let upstream: ReturnType<typeof vi.fn>;
beforeEach(() => {
  jar.clear();
  process.env.NEXT_PUBLIC_API_BASE_URL = 'https://api.test';
  upstream = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', upstream);
});

describe('sign-in', () => {
  it('puts the token in an httpOnly SameSite=Strict cookie and never in the response body', async () => {
    upstream.mockResolvedValueOnce(new Response(JSON.stringify({ accessToken: 'SECRET-TOKEN', expiresIn: 3600, user: { id: 'u1', role: 'TENANT_ADMIN' } }), { status: 200 }));
    const res = await login(app('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'a@b.co', password: 'pw' }) }));
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain('SECRET-TOKEN');
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain(`${TOKEN_COOKIE}=SECRET-TOKEN`);
    expect(cookie.toLowerCase()).toContain('httponly');
    expect(cookie.toLowerCase()).toContain('samesite=strict');
    expect(cookie).toContain('Max-Age=3600');
    expect(upstream.mock.calls[0][0]).toBe('https://api.test/auth/login');
  });
  it('passes a wrong password through as 401 without setting a cookie', async () => {
    upstream.mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Invalid email or password' }), { status: 401 }));
    const res = await login(app('/api/auth/login', { method: 'POST', body: '{}' }));
    expect(res.status).toBe(401);
    expect(res.headers.get('set-cookie')).toBeNull();
  });
  it('refuses a request that does not carry the app header (a cross-site form)', async () => {
    const res = await login(new Request('https://portal.test/api/auth/login', { method: 'POST', body: '{}' }));
    expect(res.status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });
  it('refuses a request from another origin even with the header', async () => {
    const res = await login(app('/api/auth/login', { method: 'POST', body: '{}', headers: { origin: 'https://evil.test' } }));
    expect(res.status).toBe(403);
  });
  it('revokes the token on the API, then clears the cookie, on sign-out', async () => {
    jar.set(TOKEN_COOKIE, 'tok');
    const res = await logout(app('/api/auth/logout', { method: 'POST' }));
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toMatch(/Max-Age=0/);
    const [url, init] = upstream.mock.calls[0];
    expect(url).toBe('https://api.test/auth/logout');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer tok');
  });
  it('still signs this browser out when the API cannot be reached', async () => {
    jar.set(TOKEN_COOKIE, 'tok');
    upstream.mockRejectedValueOnce(new Error('down'));
    const res = await logout(app('/api/auth/logout', { method: 'POST' }));
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toMatch(/Max-Age=0/);
  });
  it('does not call the API when nobody is signed in', async () => {
    expect((await logout(app('/api/auth/logout', { method: 'POST' }))).status).toBe(204);
    expect(upstream).not.toHaveBeenCalled();
  });
  it('reports when the token expires, from expiresAt or expiresIn', async () => {
    upstream.mockResolvedValueOnce(new Response(JSON.stringify({ accessToken: 't', tokenType: 'Bearer', expiresIn: 43200, expiresAt: '2026-11-28T06:00:00.000Z', user: { id: 'u' } }), { status: 200 }));
    expect(await (await login(app('/api/auth/login', { method: 'POST', body: '{}' }))).json()).toEqual({ user: { id: 'u' }, expiresAt: '2026-11-28T06:00:00.000Z' });
    upstream.mockResolvedValueOnce(new Response(JSON.stringify({ accessToken: 't', expiresIn: 60, user: { id: 'u' } }), { status: 200 }));
    const body = await (await login(app('/api/auth/login', { method: 'POST', body: '{}' }))).json();
    expect(Date.parse(body.expiresAt) - Date.now()).toBeGreaterThan(55_000);
  });
});

describe('who am I', () => {
  it('is 401 without a cookie, and does not call the API', async () => {
    expect((await me()).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });
  it('drops a token the API rejects', async () => {
    jar.set(TOKEN_COOKIE, 'old');
    upstream.mockResolvedValueOnce(new Response('{"message":"Unauthorized"}', { status: 401 }));
    const res = await me();
    expect(res.status).toBe(401);
    expect(res.headers.get('set-cookie')).toMatch(/Max-Age=0/);
  });
});

describe('the API proxy', () => {
  it('adds the bearer token from the cookie and forwards the query', async () => {
    jar.set(TOKEN_COOKIE, 'tok');
    const res = await proxyGet(app('/api/v1/vouchers?q=AB&limit=50'), ctx('vouchers'));
    expect(res.status).toBe(200);
    const [url, init] = upstream.mock.calls[0];
    expect(url).toBe('https://api.test/vouchers?q=AB&limit=50');
    expect((init.headers as Headers).get('authorization')).toBe('Bearer tok');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });
  it('forwards the body and the idempotency key of a sale', async () => {
    jar.set(TOKEN_COOKIE, 'tok');
    await proxyPost(app('/api/v1/pos/sales', { method: 'POST', body: '{"planId":"p"}', headers: { 'content-type': 'application/json', 'idempotency-key': 'k1' } }), ctx('pos', 'sales'));
    const [url, init] = upstream.mock.calls[0];
    expect(url).toBe('https://api.test/pos/sales');
    expect((init.headers as Headers).get('idempotency-key')).toBe('k1');
    expect(Buffer.from(init.body as ArrayBuffer).toString()).toBe('{"planId":"p"}');
  });
  it('forwards every area the screens call, the platform owner\'s included', async () => {
    jar.set(TOKEN_COOKIE, 'tok');
    for (const path of [['platform', 'overview'], ['platform', 'account'], ['billing', 'account'], ['billing', 'payments', 'x', 'image'], ['provider-invoices']]) {
      upstream.mockClear();
      expect((await proxyGet(app('/api/v1/x'), ctx(...path))).status).toBe(200);
      expect(upstream).toHaveBeenCalledTimes(1);
    }
  });
  it('is 401 without a cookie', async () => {
    expect((await proxyGet(app('/api/v1/vouchers'), ctx('vouchers'))).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });
  it('only forwards the paths the screens use, and no tricks with dots', async () => {
    jar.set(TOKEN_COOKIE, 'tok');
    for (const path of [['auth', 'bootstrap'], ['health'], ['portal', 'x'], ['vouchers', '..', 'auth', 'login'], ['', 'vouchers']]) {
      expect((await proxyGet(app('/api/v1/x'), ctx(...path))).status).toBe(404);
    }
    expect(upstream).not.toHaveBeenCalled();
  });
  it('does not forward a state-changing call that is not from this app', async () => {
    jar.set(TOKEN_COOKIE, 'tok');
    const res = await proxyPost(new Request('https://portal.test/api/v1/vouchers/ABCD/disable', { method: 'POST' }), ctx('vouchers', 'ABCD', 'disable'));
    expect(res.status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });
  it('passes the API\'s own error through', async () => {
    jar.set(TOKEN_COOKIE, 'tok');
    upstream.mockResolvedValueOnce(new Response('{"message":"Not your tenant"}', { status: 403, headers: { 'content-type': 'application/json' } }));
    const res = await proxyGet(app('/api/v1/plans'), ctx('plans'));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ message: 'Not your tenant' });
  });
  it('says 502 when the API cannot be reached', async () => {
    jar.set(TOKEN_COOKIE, 'tok');
    upstream.mockRejectedValueOnce(new Error('down'));
    expect((await proxyGet(app('/api/v1/plans'), ctx('plans'))).status).toBe(502);
  });
});
