import type { HotspotContext } from './portal-types';

const MAC = /^[0-9A-Fa-f]{2}([:-][0-9A-Fa-f]{2}){5}$/;

function privateIpv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b, c, d] = m.slice(1).map(Number);
  if ([a, b, c, d].some((n) => n > 255)) return false;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

/**
 * Whether it is safe to hand a voucher to this address. The link that brings a customer here carries it,
 * so anyone can put anything in it: posting the voucher to an address on the open internet would give
 * it away. Only a router on the customer's own network qualifies: a private address, or a local name
 * such as hotspot.local. Credentials in the address and other schemes are refused.
 */
export function isSafeLoginUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  if (privateIpv4(host)) return true;
  // A router's own name: hotspot.local, router.lan, or a name with no dots at all.
  if (host.endsWith('.local') || host.endsWith('.lan') || host.endsWith('.home.arpa')) return true;
  return /^[a-z0-9-]+$/.test(host) && host !== 'localhost';
}

/** The pieces of the query string the hotspot adds, checked and trimmed. Anything odd is dropped. */
export function readHotspotContext(params: { get(name: string): string | null }): HotspotContext {
  const ctx: HotspotContext = {};
  const mac = params.get('mac');
  if (mac && MAC.test(mac)) ctx.mac = mac.toUpperCase().replaceAll('-', ':');
  const ip = params.get('ip');
  if (ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip)) ctx.ip = ip;
  const nas = params.get('nas');
  if (nas && /^[\w.:-]{1,60}$/.test(nas)) ctx.nas = nas;
  const login = params.get('login');
  if (login && isSafeLoginUrl(login)) ctx.loginUrl = login;
  return ctx;
}

/** The same context as a query string, to carry it from page to page. */
export function hotspotQuery(ctx: HotspotContext): string {
  const p = new URLSearchParams();
  if (ctx.mac) p.set('mac', ctx.mac);
  if (ctx.ip) p.set('ip', ctx.ip);
  if (ctx.nas) p.set('nas', ctx.nas);
  if (ctx.loginUrl) p.set('login', ctx.loginUrl);
  const s = p.toString();
  return s ? `?${s}` : '';
}
