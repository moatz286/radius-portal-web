/**
 * The sign-in lives in an httpOnly cookie, not in anything the page's JavaScript can read. The API
 * only knows bearer tokens, so the portal's own server (the route handlers under /api) adds the
 * `Authorization` header from this cookie when it forwards a call. A script injected into a page
 * therefore cannot steal the token; the cookie is SameSite=Strict, so another site cannot make
 * the browser send it either.
 */
export const TOKEN_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-rb_session' : 'rb_session';

/** The longest a sign-in is kept in the browser, whatever the API says (its own token lifetime still applies). */
const MAX_AGE_SECONDS = 12 * 60 * 60;

export function cookieOptions(expiresIn: unknown) {
  const seconds = typeof expiresIn === 'number' && expiresIn > 0 ? Math.min(expiresIn, MAX_AGE_SECONDS) : MAX_AGE_SECONDS;
  return { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/', maxAge: seconds };
}

/** Where the API is, for calls the portal's server makes on a user's behalf. */
export function apiOrigin(): string | null {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL;
  return base ? base.replace(/\/+$/, '') : null;
}

/** A state-changing call must carry this header: a plain cross-site form cannot add it. */
export const CSRF_HEADER = 'x-portal-request';

export function isSameSiteRequest(req: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  if (req.headers.get(CSRF_HEADER) !== '1') return false;
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === (req.headers.get('x-forwarded-host') ?? req.headers.get('host'));
  } catch {
    return false;
  }
}

/** Holds the owner's own sign-in while they work as a provider; httpOnly like the main one, and gone when the session ends. */
export const OWNER_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-rb_owner' : 'rb_owner';
