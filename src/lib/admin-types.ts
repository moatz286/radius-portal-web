/** What the billing API returns to signed-in users (radius-billing-core: modules/*, as presented by each service). */

export type Role = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'RESELLER';

export interface AuthUser {
  id: string;
  tenantId: string | null;
  resellerId: string | null;
  role: Role;
  email: string;
  locale: string;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  currency: string;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
}

export interface Plan {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  price: string;
  validitySeconds: number;
  uptimeSeconds: number | null;
  dataMiB: number | null;
  downKbps: number;
  upKbps: number;
  simultaneousUse: number;
  macBind: boolean;
  idleTimeout: number | null;
  interimInterval: number;
  isActive: boolean;
}

export type VoucherStatus = 'UNUSED' | 'ACTIVE' | 'EXPIRED' | 'DEPLETED' | 'DISABLED' | 'REFUNDED';
export const VOUCHER_STATUSES: VoucherStatus[] = ['UNUSED', 'ACTIVE', 'EXPIRED', 'DEPLETED', 'DISABLED', 'REFUNDED'];

export interface Voucher {
  id: string;
  code: string;
  planId: string;
  batchId: string | null;
  resellerId: string | null;
  status: VoucherStatus;
  soldAt: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface VoucherDetail extends Voucher {
  usage: { octets: number; seconds: number; lastSessionAt: string | null };
}

export type BatchLayout = 'A4' | 'T58' | 'T80';

export interface CreatedBatch {
  id: string;
  planId: string;
  resellerId: string | null;
  quantity: number;
  layout: BatchLayout;
  status: string;
  codes: string[];
}

export interface Check {
  code: string;
  result: 'pass' | 'fail' | 'unverified';
  detail: string;
}

export interface ParsedReceipt {
  trxId: string | null;
  amountMinor: number | null;
  localDate: string | null;
  localTime: string | null;
  occurredAt: string | null;
  fromAccount: string | null;
  toAccount: string | null;
  status: string | null;
  issues: { code: string; message?: string }[];
}

export interface Receipt {
  id: string;
  claimedTrxId: string;
  decision: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejectReason: string | null;
  checks: Check[] | null;
  parsed: ParsedReceipt | null;
  uploadedAt: string;
  imageUrl: string;
  reference: { id: string; code: string; kind: string; amount: string; status: string; expiresAt: string };
}

export interface LiveSession {
  id: string;
  voucher: string | null;
  planCode: string | null;
  device: { address: string; name: string | null };
  startedAt: string;
  lastUpdateAt: string | null;
  stoppedAt: string | null;
  seconds: number | null;
  inputOctets: number | null;
  outputOctets: number | null;
  ip: string | null;
  mac: string | null;
  terminateCause: string | null;
}

export interface NasDevice {
  id: number;
  tenantId: string;
  shortname: string;
  tunnelIp: string;
  wgPublicKey: string;
  description: string | null;
  apiUser: string | null;
  hasApiPassword: boolean;
  apiPort: number;
  lastSeenAt: string | null;
  isActive: boolean;
}

export interface Reseller {
  id: string;
  tenantId: string;
  parentId: string | null;
  name: string;
  phone: string | null;
  balance: string;
  creditLimit: string;
  available: string;
  discountPct: string;
  isActive: boolean;
}

export type TransactionType = 'TOPUP' | 'VOUCHER_SALE' | 'ONLINE_SALE' | 'REFUND' | 'ADJUSTMENT';

export interface Transaction {
  id: string;
  type: TransactionType;
  status: string;
  amount: string;
  balanceAfter: string | null;
  resellerId: string | null;
  batchId: string | null;
  meta: { planCode?: string; quantity?: number; reason?: string; unitPrice?: string; discountPct?: string; refundOf?: string } | null;
  createdAt: string;
}

export interface Wallet extends Reseller {
  recent: Transaction[];
}

export interface Sale {
  transactionId: string;
  batchId: string | null;
  total: string;
  balance: string | null;
  layout: BatchLayout;
  plan: { id: string; code: string; name: string; price: string } | null;
  codes: string[];
  replayed?: boolean;
}

export interface Summary {
  vouchersByStatus: Partial<Record<VoucherStatus, number>>;
  sessionsOnline: number;
  receiptsAwaitingReview: number;
  today: { day: string; count: number; revenue: string };
}

export interface SalesReport {
  from: string;
  to: string;
  total: string;
  count: number;
  days: { day: string; count: number; revenue: string }[];
}

export interface UsageReport {
  from: string;
  to: string;
  days: { day: string; sessions: number; seconds: number; inputOctets: number; outputOctets: number }[];
}

export interface PaymentSettings {
  toAccount?: string | null;
  accountTitle?: string | null;
  autoSettleExactMatches?: boolean;
  referenceTtlMinutes?: number;
}

export interface TenantUser {
  id: string;
  email: string;
  role: Role;
  tenantId: string | null;
  resellerId: string | null;
  locale: string;
  isActive: boolean;
  lastLoginAt: string | null;
}
