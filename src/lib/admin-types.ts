/** What the billing API returns to signed-in users (radius-billing-core: modules/*, as presented by each service). */

export type Role = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'RESELLER';

export interface AuthUser {
  id: string;
  tenantId: string | null;
  resellerId: string | null;
  role: Role;
  email: string;
  locale: string;
  /** null: everything (an administrator without a staff role, and every non-administrator). A list: only these kinds of administrator work. */
  permissions?: string[] | null;
  /** Set while the platform owner works as this user: the owner's id. */
  impersonatedBy?: string;
  /** While impersonating: nothing can be changed. */
  readOnly?: boolean;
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
  ownerId?: string | null;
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
  /** After this much data in the period the subscriber slows to this speed (subscribers only). */
  fairUse?: { afterMiB: number; downKbps: number; upKbps: number } | null;
  /** Another speed at certain Khartoum times of day, such as a night boost. */
  speedWindows?: SpeedWindow[];
}

export interface SpeedWindow {
  from: string;
  to: string;
  downKbps: number;
  upKbps: number;
}

export type VoucherStatus = 'UNUSED' | 'ACTIVE' | 'EXPIRED' | 'DEPLETED' | 'DISABLED' | 'REFUNDED';
export const VOUCHER_STATUSES: VoucherStatus[] = ['UNUSED', 'ACTIVE', 'EXPIRED', 'DEPLETED', 'DISABLED', 'REFUNDED'];

export interface Voucher {
  id: string;
  code: string;
  planId: string;
  planCode: string;
  planName: string;
  /** Null for stock that has no reseller. */
  resellerName: string | null;
  batchId: string | null;
  resellerId: string | null;
  status: VoucherStatus;
  soldAt: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  /** Set on a card an administrator deleted; it is shown only in the deleted view. */
  deletedAt?: string | null;
  createdAt: string;
  /** Only in the list. `leftOctets` is null when the plan has no data limit. */
  traffic?: { sessions: number; seconds: number; inputOctets: number; outputOctets: number; leftOctets: number | null } | null;
}

/** Which day of a card a date filter is about. */
export type VoucherDate = 'used' | 'sold' | 'created';
export interface VoucherSummary { total: number; used: number; notUsed: number; sold: number; byStatus: Partial<Record<VoucherStatus, number>>;
  /** `recorded`: paid through the platform. `unrecorded`: used cards with no sale on record, at the plan's price today. Null for a reseller. */
  earned: { total: string; recorded: { cards: number; amount: string }; unrecorded: { cards: number; amount: string } } | null }
export type VoucherView = 'used' | 'sold' | 'expired' | 'deleted';

export interface VoucherDetail extends Voucher {
  usage: { octets: number; seconds: number; lastSessionAt: string | null };
}

export type BatchLayout = 'A4' | 'T58' | 'T80';

/** A group of cards made together, with how many are in each state. */
export interface BatchGroup {
  id: string;
  planId: string;
  planCode: string | null;
  planName: string | null;
  dataMiB: number | null;
  resellerId: string | null;
  resellerName: string | null;
  quantity: number;
  layout: BatchLayout;
  status: string;
  createdAt: string;
  counts: Partial<Record<VoucherStatus, number>>;
  /** Cards handed out (sold), whether or not used yet. */
  sold: number;
}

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
  reviewedAt: string | null;
  /** A user id, or "system" for an automatic settlement. Null while waiting. */
  reviewedBy: string | null;
  imageUrl: string;
  /** Null for top-ups and for purchases made without a hotspot hand-over. */
  plan: { id: string; code: string; name: string } | null;
  customerMac: string | null;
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

export type DeviceHealthStatus = 'online' | 'degraded' | 'offline' | 'unknown' | 'disabled';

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
  isActive: boolean;
  groupId?: string | null;
  groupName?: string | null;
  lastSeenAt: string | null;
  health: { status: DeviceHealthStatus; reason: string };
  lastAccountingAt: string | null;
  openSessions: number;
  failedCommands: number;
  probe: { at: string | null; ok: boolean | null; error: string | null; version: string | null; board: string | null; uptimeSeconds: number | null; cpuLoad: number | null };
}

/** POST /nas and POST /nas/:id/rotate-secret show the RADIUS secret once, with the router script that contains it. */
export interface DeviceSecret {
  radiusSecret: string;
  routerosScript: string;
  missingSettings: string[];
}
export type CreatedDevice = NasDevice & DeviceSecret & { note?: string };
export interface RotatedSecret extends DeviceSecret {
  id: number;
}
export interface Provision {
  routerosScript: string;
  missingSettings: string[];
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

export type PaymentState = 'OPEN' | 'AWAITING_REVIEW' | 'PAID' | 'EXPIRED' | 'CANCELLED';

export type TransactionType = 'TOPUP' | 'VOUCHER_SALE' | 'ONLINE_SALE' | 'REFUND' | 'ADJUSTMENT';

export interface Tender {
  method: 'CASH';
  received: string;
  change: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  status: string;
  amount: string;
  balanceAfter: string | null;
  resellerId: string | null;
  batchId: string | null;
  /** The user who made it. Null on older rows and on online sales. */
  createdBy: string | null;
  shiftId: string | null;
  meta: {
    planId?: string;
    planCode?: string;
    quantity?: number;
    unitPrice?: string;
    discountPct?: string;
    retailTotal?: string;
    walletCost?: string;
    /** True for an admin's direct sale. */
    direct?: boolean;
    tender?: Tender | null;
    reason?: string;
    refundOf?: string;
    retailRefunded?: string;
  } | null;
  createdAt: string;
}

export interface Wallet extends Reseller {
  recent: Transaction[];
}

export interface Sale {
  transactionId: string;
  batchId: string | null;
  /** What left the wallet: "0.00" for an admin's direct sale. */
  total: string;
  /** Price x quantity, before any reseller discount. */
  retailTotal: string;
  tender: Tender | null;
  /** Null for an admin's direct sale. */
  balance: string | null;
  layout: BatchLayout;
  shiftId: string | null;
  plan: { id: string; code: string; name: string; price: string } | null;
  codes: string[];
  replayed?: boolean;
}

export interface ShiftTotals {
  salesCount: number;
  vouchersSold: number;
  retailTotal: string;
  walletCost: string;
  refundCount: number;
  refunds: string;
  cashTotal: string;
  cashRefunds: string;
}

export interface Shift {
  id: string;
  status: 'OPEN' | 'CLOSED';
  openedAt: string;
  closedAt: string | null;
  notes: string | null;
  cashier: { id: string; email: string; resellerName: string | null };
  openingFloat: string;
  totals: ShiftTotals;
  expectedCash: string;
  countedCash: string | null;
  /** Counted minus expected; negative means the till is short. Null until closed. */
  variance: string | null;
}

export interface TopUp {
  id: string;
  code: string;
  amount: string;
  kind: 'TOPUP';
  status: PaymentState;
  expiresAt: string;
  payTo: { account: string; title: string };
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
  staffRoleId?: string | null;
}

// ---- subscribers (docs/subscribers.md)

export type SubscriberStatus = 'PENDING' | 'ACTIVE' | 'EXPIRED' | 'DISABLED';
export const SUBSCRIBER_STATUSES: SubscriberStatus[] = ['PENDING', 'ACTIVE', 'EXPIRED', 'DISABLED'];

export interface SubscriberQuota {
  data: { capBytes: number | null; usedBytes: number; remainingBytes: number | null };
  time: { capSeconds: number | null; usedSeconds: number; remainingSeconds: number | null };
}

export interface Subscriber {
  id: string;
  username: string;
  fullName: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  service: 'PPPOE' | 'HOTSPOT';
  status: SubscriberStatus;
  planId: string;
  planCode: string | null;
  planName: string | null;
  resellerId: string | null;
  resellerName: string | null;
  groupId: string | null;
  groupName: string | null;
  staticIp: string | null;
  boundMac: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  /** Credit when positive, debt when negative. */
  balance: string;
  debtSince: string | null;
  disabledReason: 'ADMIN' | 'DEBT' | null;
  autoRenew: boolean;
  autoRenewError: string | null;
  daysLeft: number | null;
  createdAt: string;
  online?: boolean;
  usage?: { seconds: number; bytes: number; lastSessionAt: string | null };
  quota?: SubscriberQuota;
}

export interface SubscriberSession {
  id: string;
  startedAt: string;
  stoppedAt: string | null;
  seconds: number | null;
  inputOctets: number | null;
  outputOctets: number | null;
  ip: string | null;
  mac: string | null;
  device: string | null;
  terminateCause: string | null;
}

export interface SubscriberRenewal {
  transactionId: string;
  at: string;
  amount: string;
  periods: number;
  planCode: string | null;
  expiresAt: string | null;
  createdBy: string | null;
}

export interface SubscriberDetail extends Subscriber {
  throttled: boolean;
  recentSessions: SubscriberSession[];
  renewals: SubscriberRenewal[];
}

export interface SubscriberSummary {
  total: number;
  pending: number;
  active: number;
  expired: number;
  disabled: number;
  online: number;
  expiringIn3Days: number;
  debtors: number;
  totalDebt: string;
  totalCredit: string;
}

export interface SubscriberCreated {
  subscriber: Subscriber;
  /** Shown once; null when the same request was replayed. */
  password: string | null;
  activation: { transactionId: string; total: string; retailTotal: string; balance: string | null } | null;
}

export interface UsageDay {
  day: string;
  sessions: number;
  seconds: number;
  inputOctets: number;
  outputOctets: number;
}

export interface UsageHistory {
  subscriberId: string;
  username: string;
  from: string;
  to: string;
  totals: { sessions: number; seconds: number; inputOctets: number; outputOctets: number; averageBytesPerDay: number; busiestDay: { day: string; bytes: number } | null };
  days: UsageDay[];
}

export interface SubscriberLedgerEntry {
  id: string;
  kind: string;
  amount: string;
  balanceAfter: string;
  note: string | null;
  method: string | null;
  transactionId: string | null;
  createdAt: string;
}

export interface ImportRow {
  row: number;
  username: string;
  ok: boolean;
  error?: { code: string; message: string };
  /** A password that was made for the row; shown once. */
  password?: string;
}

export interface ImportReport {
  dryRun: boolean;
  fileError: string | null;
  summary: { rows: number; ok: number; failed: number; newGroups: number; withBalance: number; generatedPasswords: number };
  ignoredColumns: string[];
  rows: ImportRow[];
}

// ---- settings

export interface SubscriberPolicy {
  expiryHour: number | null;
  stopDebtors: { enabled: boolean; afterDays: number };
  deleteExpired: { enabled: boolean; afterMonths: number };
  preview?: { wouldSuspend: number; wouldDelete: number };
}

export interface CustomerAppSettings {
  enabled: boolean;
  viewUsage: boolean;
  viewLedger: boolean;
  renew: boolean;
  buyAddOns: boolean;
  changePassword: boolean;
}

export type TemplateKind = 'expirySoon' | 'expired' | 'debtSuspended';

export interface ReminderSettings {
  enabled: boolean;
  provider: 'webhook' | 'twilio' | null;
  ready: boolean;
  countryCode: string;
  webhook: { url: string | null; secretSet: boolean };
  twilio: { accountSid: string | null; from: string | null; channel: 'sms' | 'whatsapp'; authTokenSet: boolean };
  triggers: { expirySoon: { enabled: boolean; daysBefore: number }; expired: { enabled: boolean }; debtSuspended: { enabled: boolean } };
  templates: Partial<Record<TemplateKind, string>>;
  defaultTemplates: Record<TemplateKind, string>;
  placeholders: string[];
  cardTemplate: string | null;
  defaultCardTemplate: string;
  cardPlaceholders: string[];
}

export type MessageStatus = 'PENDING' | 'SENDING' | 'SENT' | 'FAILED' | 'SKIPPED';
export type MessageKind = 'EXPIRY_SOON' | 'EXPIRED' | 'DEBT_SUSPENDED' | 'TEST' | 'CARD';

export interface MessageLogItem {
  id: string;
  subscriberId: string | null;
  username: string | null;
  phone: string | null;
  kind: MessageKind;
  status: MessageStatus;
  body: string;
  provider: string | null;
  error: string | null;
  attempts: number;
  nextAttemptAt: string | null;
  createdAt: string;
  sentAt: string | null;
}

export interface StaffRole {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  users: number;
}

export interface SubscriberGroup {
  id: string;
  name: string;
  notes: string | null;
  subscribers: number;
}

export type BulkAction = 'renew' | 'disconnect' | 'disable' | 'enable' | 'delete';

export interface BulkResult {
  action: string;
  requested: number;
  succeeded: number;
  failed: number;
  results: { id: string; username: string | null; ok: boolean; code?: string; message?: string }[];
}

export interface TrashedSubscriber extends Subscriber {
  trashedAt: string;
  purgeAt: string;
}

export interface AddOn {
  id: string;
  code: string;
  name: string;
  price: string;
  extraMiB: number | null;
  extraSeconds: number | null;
  isActive: boolean;
}

export interface TopUsageRow {
  rank: number;
  subscriberId: string;
  username: string;
  fullName: string;
  planCode: string;
  sessions: number;
  seconds: number;
  inputOctets: number;
  outputOctets: number;
  totalBytes: number;
}
export interface TopUsage { from: string; to: string; sort: 'bytes' | 'seconds'; items: TopUsageRow[] }

export type SignupStatus = 'NEW' | 'CONTACTED' | 'APPROVED' | 'REJECTED';
export interface SignupRequest {
  id: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  tier: string | null;
  desiredSlug: string | null;
  message: string | null;
  status: SignupStatus;
  note: string | null;
  createdAt: string;
}

export interface PackageLimits { subscribers: number | null; servers: number | null; cardsPerMonth: number | null }
export interface PackageUsage { limits: PackageLimits; usage: { subscribers: number; servers: number; cardsPerMonth: number } }

// ---- provider billing (the platform's own invoices to a provider)
export type ProviderInvoiceStatus = 'OPEN' | 'PAID' | 'VOID';
export interface ProviderInvoice {
  id: string; tenantId: string; tier: string; amount: string; periodStart: string; periodEnd: string; dueAt: string;
  status: ProviderInvoiceStatus; paidAt: string | null; method: string | null; reference: string | null; note: string | null;
  tenant?: { id: string; name: string; slug: string; status: string } | null;
}
export interface BillingView {
  billing: { tier: string; price: string; graceDays: number; autoInvoice: boolean; suspendedForDebt: boolean } | null;
  status: string | null; owing: string; nextDueAt: string | null; invoices: ProviderInvoice[];
}

export interface BillingAccount { bankName: string; accountName: string; accountNumber: string; note: string | null }
export type ProviderPaymentStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export interface ProviderPayment {
  id: string; tenantId: string; tenant: { name: string; slug: string } | null; invoiceId: string;
  invoice: { amount: string; tier: string; periodStart: string; periodEnd: string } | null;
  amount: string; reference: string; note: string | null; status: ProviderPaymentStatus; rejectReason: string | null;
  createdAt: string; decidedAt: string | null; imageUrl: string;
}

export interface PlatformProvider {
  id: string;
  name: string;
  slug: string;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
  tier: string | null;
  price: string | null;
  suspendedForDebt: boolean;
  owing: string;
  overdue: boolean;
  subscribers: { used: number; limit: number | null };
  servers: { used: number; limit: number | null };
  devices: { total: number; online: number; degraded: number; offline: number; unknown: number; disabled: number; openSessions: number };
}

export interface PlatformOverview {
  generatedAt: string;
  totals: { providers: number; active: number; suspended: number; overdue: number; owing: string; subscribers: number };
  health: {
    database: { status: 'up' | 'down' | 'not-configured'; ms: number | null };
    redis: { status: 'up' | 'down' | 'not-configured'; ms: number | null };
    devices: PlatformProvider['devices'];
    backlog: { commandsPending: number; oldestCommandSeconds: number; commandsFailed24h: number; messagesPending: number; messagesFailed24h: number; receiptsPending: number; callbacksRejected24h: number };
  };
  providers: PlatformProvider[];
}

export interface Outlet {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  resellerId: string | null;
  isActive: boolean;
  createdAt: string;
  stats: { batches: number; cards: number; unused: number; used: number; handedValue: string; usedValue: string };
}

export interface LoginAttempt {
  id: string;
  username: string;
  accepted: boolean;
  at: string;
  mac: string | null;
  device: string | null;
  /** What the name belongs to now (usually explains a rejection); null for a name that belongs to nobody. */
  account: { kind: 'VOUCHER' | 'SUBSCRIBER'; status: string; planCode: string | null } | null;
  /** The likeliest cause of a rejection; null when accepted. */
  reason?: string | null;
}

export interface DistributorItem {
  resellerId: string;
  name: string;
  isActive: boolean;
  discountPct: string;
  sales: number;
  retailTotal: string;
  walletCost: string;
  refunds: number;
  netRetail: string;
  netCost: string;
  margin: string;
  topUps: string;
  adjustments: string;
  balance: string;
  creditLimit: string;
}
export interface DistributorsReport {
  from: string;
  to: string;
  items: DistributorItem[];
  totals: { sales: number; netRetail: string; netCost: string; margin: string; topUps: string; balance: string };
}

export interface DeviceGroup {
  id: string;
  name: string;
  notes: string | null;
  devices: number;
  createdAt: string;
}

export const DESIGN_FIELDS = ['planName', 'price', 'validity', 'data', 'speed', 'uptime'] as const;
export type DesignField = (typeof DESIGN_FIELDS)[number];
export interface DesignConfig {
  columns: number;
  cardWidthMm: number;
  cardHeightMm: number;
  gapMm: number;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  title: string;
  footer: string;
  logoUrl?: string;
  /** A picture drawn behind every card: a data address of a PNG, JPEG or WebP. */
  backgroundImage?: string;
  fields: DesignField[];
  codeLabel: string;
  currency: string;
  codeFontPt: number;
  border: boolean;
  radiusMm: number;
  /** A QR code of the card's code in the corner, when the card is big enough to scan. */
  showQr: boolean;
  /** Where each part sits on the card when placed by hand: its middle, as a percentage of the card's width (x) and height (y). */
  positions: Partial<Record<'title' | 'code' | 'info' | 'qr', { x: number; y: number }>>;
  /** Use this design for the cards of one plan when no design is chosen. */
  forPlanId: string | null;
}
export interface CardDesign {
  id: string;
  name: string;
  layout: BatchLayout;
  config: DesignConfig;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OnlineProvider {
  provider: string | null;
  configured: boolean;
  availableProviders: string[];
  webhookPath: string | null;
}
export type CallbackStatus = 'PROCESSED' | 'REJECTED' | 'IGNORED' | string;
export interface PaymentCallback {
  id: string;
  provider: string;
  eventId: string;
  status: CallbackStatus;
  error: string | null;
  transactionId: string | null;
  receivedAt: string;
  processedAt: string | null;
  body: unknown;
}

export interface PlatformOwner {
  id: string;
  email: string;
}

export interface Expense {
  id: string;
  category: string;
  amount: string;
  note: string | null;
  /** A Khartoum calendar day, YYYY-MM-DD. */
  spentOn: string;
  createdBy: string | null;
  createdAt: string;
}

export interface ExpensePage extends Page<Expense> {
  /** The total of everything that matches the filters, not only this page. */
  total: string;
}

export interface FinancialReport {
  from: string;
  to: string;
  days: { day: string; revenue: string; expenses: string; net: string }[];
  totals: { revenue: string; expenses: string; net: string };
  expensesByCategory: { category: string; count: number; total: string }[];
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  actorEmail: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  meta: Record<string, unknown> | null;
}

export type ExtensionStatus = 'ACTIVE' | 'SETTLED' | 'ENDED' | 'CANCELLED';

/** Free days given to a subscriber before they pay. */
export interface SubscriberExtension {
  id: string;
  subscriberId: string;
  previousExpiresAt: string | null;
  extendedUntil: string;
  reason: string | null;
  status: ExtensionStatus;
  grantedBy: string | null;
  createdAt: string;
  closedAt: string | null;
}

export interface HotspotSettings {
  title: string;
  welcome: string;
  logoUrl: string | null;
  primaryColor: string;
  supportPhone: string | null;
  terms: string | null;
  walledGarden: string[];
}

export interface StorefrontSettings {
  enabled: boolean;
  title: string;
  description: string;
  logoUrl: string | null;
  primaryColor: string;
  contactPhone: string | null;
  whatsapp: string | null;
  planIds: string[] | null;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  /** Showing now: switched on and inside its dates. */
  live: boolean;
  createdAt: string;
}

export type TunnelStatus = 'connected' | 'stale' | 'down' | 'never' | 'unknown';

export interface RemoteAccess {
  /** False until the platform has a public host set for Winbox. */
  configured: boolean;
  enabled: boolean;
  host: string | null;
  port: number | null;
  address: string | null;
  until: string | null;
  remainingSeconds: number;
}

export interface TunnelItem {
  id: number;
  shortname: string;
  tunnelIp: string | null;
  status: TunnelStatus;
  lastHandshakeAt: string | null;
  handshakeAgeSeconds: number | null;
  rxBytes: number | null;
  txBytes: number | null;
  checkedAt: string | null;
  remoteAccess: RemoteAccess;
}

export interface VpnReport {
  total: number;
  connected: number;
  stale: number;
  down: number;
  never: number;
  unknown: number;
  items: TunnelItem[];
}

export interface NetworkUsage {
  from: string;
  to: string;
  totals: { sessions: number; inputOctets: number; outputOctets: number };
  devices: { id: number; shortname: string; sessions: number; users: number; seconds: number; inputOctets: number; outputOctets: number }[];
  days: { day: string; sessions: number; inputOctets: number; outputOctets: number }[];
}

export interface LoginSummary {
  from: string;
  to: string;
  totals: { accepted: number; rejected: number };
  days: { day: string; accepted: number; rejected: number }[];
  topRejectedAccounts: { username: string; rejected: number }[];
  devices: { device: string | null; accepted: number; rejected: number }[];
}

export type TicketStatus = 'OPEN' | 'ANSWERED' | 'CLOSED';

export interface TicketSummary {
  id: string;
  subject: string;
  status: TicketStatus;
  createdAt: string;
  lastMessageAt: string;
  closedAt: string | null;
  subscriberId: string;
  subscriber: { id: string; username: string; fullName: string; phone: string | null } | null;
}

export interface TicketPage extends Page<TicketSummary> {
  /** Every ticket waiting for staff to answer. */
  openCount: number;
}

export interface TicketMessage {
  id: string;
  author: 'SUBSCRIBER' | 'STAFF';
  body: string;
  createdAt: string;
}

export interface TicketDetail extends TicketSummary {
  messages: TicketMessage[];
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
  isActive: boolean;
}

export interface TelegramSettings {
  enabled: boolean;
  ready: boolean;
  tokenSet: boolean;
  chatId: string | null;
  events: { ticket: boolean; receipt: boolean };
}

export interface SearchResults {
  subscribers: { id: string; username: string; fullName: string; phone: string | null; status: string }[];
  vouchers: { code: string; status: string; planName: string | null }[];
  resellers: { id: string; name: string; phone: string | null }[];
  tickets: { id: string; subject: string; status: string }[];
}

export interface PlatformNotice {
  id: string;
  title: string;
  body: string;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  /** Showing now: switched on and inside its dates. */
  live: boolean;
  createdAt: string;
}
