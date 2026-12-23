import type { PlatformTier } from './platform-tiers';
import type { PaymentStatus, PortalInfo, PurchaseReference, PortalPlan } from './portal-types';

/** An error the API answered with, or a failure to reach it (status 0). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** The API's machine-readable reason (docs/frontend-api.md). Switch on this, never on `message`. */
    readonly code: string | null = null,
    /** The rest of the error body: some codes carry fields such as `available` or `retailTotal`. */
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Reads an error answer: `{ statusCode, error, message, code?, ...extra }`. A validation error has no code. */
export function apiErrorFrom(status: number, body: unknown, fallback: string): ApiError {
  const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(b)) if (!['statusCode', 'error', 'message', 'code'].includes(k)) extra[k] = v;
  const { message, code } = b;
  const text = Array.isArray(message) ? message.join('; ') : typeof message === 'string' ? message : fallback;
  return new ApiError(status, text, typeof code === 'string' ? code : null, extra);
}

/**
 * Where the API is. Set NEXT_PUBLIC_API_BASE_URL when building: browsers call the API directly (so its
 * rate limits count each customer, not this server), and the value is inlined into the page.
 */
export function apiBase(): string {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!base) throw new ApiError(0, 'NEXT_PUBLIC_API_BASE_URL is not set');
  return base.replace(/\/+$/, '');
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${apiBase()}${path}`, { signal: AbortSignal.timeout(30_000), ...init });
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, e instanceof Error ? e.message : 'Network error');
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  if (!res.ok) throw apiErrorFrom(res.status, body, res.statusText);
  return body as T;
}

const json = (data: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });

export const getPortalInfo = (tenant: string) => request<PortalInfo>(`/portal/${encodeURIComponent(tenant)}`, { cache: 'no-store' });

export type PurchaseResponse = PurchaseReference & { plan: PortalPlan };

export const startPurchase = (tenant: string, input: { planId: string; mac?: string; ip?: string; nasId?: string }) =>
  request<PurchaseResponse>(`/portal/${encodeURIComponent(tenant)}/purchases`, json(input));

export const getPaymentStatus = (id: string) => request<PaymentStatus>(`/payments/${encodeURIComponent(id)}/status`, { cache: 'no-store' });

/** Sends the receipt picture itself as the request body, as the API expects. */
export const uploadReceipt = (id: string, trxId: string, image: File) =>
  request<{ receiptId: string; status: 'AWAITING_REVIEW' | 'PAID' }>(`/payments/${encodeURIComponent(id)}/receipt?trxId=${encodeURIComponent(trxId)}`, {
    method: 'POST',
    headers: { 'content-type': image.type },
    body: image,
  });

/** The packages on offer to providers. Public. */
export const listOfferedTiers = () => request<PlatformTier[]>('/platform/tiers', { cache: 'no-store' });

// ---- the customer's own account (docs/frontend-api.md, "Customer app")
export interface CustomerAccount {
  username: string;
  fullName: string;
  status: string;
  plan: { code: string; name: string; price: string } | null;
  expiresAt: string | null;
  daysLeft: number | null;
  /** Credit when positive, what they owe when negative. */
  balance: string;
  permissions: { viewUsage: boolean; viewLedger: boolean; renew: boolean; buyAddOns: boolean; changePassword: boolean };
}
export interface CustomerEntry { id: string; kind: string; amount: string; balanceAfter: string; createdAt: string }
export interface CustomerAddOn { id: string; name: string; price: string; extraMiB: number | null; extraSeconds: number | null }

const as = (token: string, init: RequestInit = {}): RequestInit => ({ cache: 'no-store', ...init, headers: { ...(init.headers as Record<string, string>), authorization: `Bearer ${token}` } });
const once = (token: string, key: string, data: unknown): RequestInit => {
  const init = json(data);
  return as(token, { ...init, headers: { ...(init.headers as Record<string, string>), 'idempotency-key': key } });
};
export const customerLogin = (username: string, password: string) => request<{ accessToken: string }>('/app/login', json({ username, password }));
export const customerMe = (token: string) => request<CustomerAccount>('/app/me', as(token));
export const customerLedger = (token: string, cursor?: string) => request<{ balance: string; items: CustomerEntry[]; nextCursor: string | null }>(`/app/ledger?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, as(token));
export const customerRenew = (token: string, key: string) => request<{ balance: string }>('/app/renew', once(token, key, { periods: 1 }));
export const customerAddOns = (token: string) => request<CustomerAddOn[]>('/app/addons', as(token));
export const customerBuyAddOn = (token: string, addOnId: string, key: string) => request<{ balance: string }>('/app/addons', once(token, key, { addOnId }));
export const customerPassword = (token: string, currentPassword: string, newPassword: string) => request<{ changed: boolean }>('/app/password', as(token, json({ currentPassword, newPassword })));

export interface RegisterInput { companyName: string; contactName: string; email: string; phone: string; password: string; tier: string; desiredSlug?: string; website?: string }
/** A company creates its own provider account with the package it chose. Public. */
export const registerProvider = (input: RegisterInput) => request<{ slug: string; email: string }>('/signup', json(input));
