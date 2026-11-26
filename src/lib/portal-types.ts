/** What the API's public portal endpoints return (radius-billing-core: /portal/:slug, /payments/:id). */

export interface PortalPlan {
  id: string;
  code: string;
  name: string;
  /** Money as the API sends it: a string with two decimals, such as "1500.00". */
  price: string;
  validitySeconds: number;
  uptimeSeconds: number | null;
  /** Total data in MiB, or null for unlimited. */
  dataMiB: number | null;
  downKbps: number;
  upKbps: number;
  simultaneousUse: number;
}

export interface PortalInfo {
  name: string;
  currency: string;
  acceptingPayments: boolean;
  payTo: { account: string; title: string } | null;
  plans: PortalPlan[];
}

export interface PurchaseReference {
  id: string;
  /** The short code the customer may put in the transfer's comment. */
  code: string;
  amount: string;
  expiresAt: string;
}

export type PaymentState = 'OPEN' | 'AWAITING_REVIEW' | 'PAID' | 'EXPIRED' | 'CANCELLED';

export interface PaymentStatus {
  id: string;
  code: string;
  amount: string;
  status: PaymentState;
  expiresAt: string;
  /** Why the last receipt was turned down, when it was. */
  rejectReason?: string | null;
  /** Present once an online sale is paid. */
  voucher?: { code: string };
}

/** What the customer's browser knows about where they connected from (a hotspot redirect adds these). */
export interface HotspotContext {
  mac?: string;
  ip?: string;
  nas?: string;
  /** The router's login address: where the voucher can be applied for them. */
  loginUrl?: string;
}
