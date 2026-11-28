/**
 * A sale that was sent but never answered. Its idempotency key is kept for the browser tab, so a reload or a press of
 * "Sell" after a dropped connection sends the same key, and the API returns the first sale instead of selling twice.
 */
export interface PendingSale {
  key: string;
  planId: string;
  quantity: number;
  /** The cash the cashier typed, as typed, or ''. */
  received: string;
}

const KEY = 'pos_pending_sale';

export function loadPending(): PendingSale | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<PendingSale> | null;
    return v && typeof v.key === 'string' && typeof v.planId === 'string' && typeof v.quantity === 'number' ? { key: v.key, planId: v.planId, quantity: v.quantity, received: typeof v.received === 'string' ? v.received : '' } : null;
  } catch {
    return null;
  }
}

export function savePending(p: PendingSale): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* the key then lives only as long as the page */
  }
}

export function clearPending(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}

/** A fresh key for a new user action. */
export const newKey = () => crypto.randomUUID();
