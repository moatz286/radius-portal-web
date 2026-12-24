import type { PlatformTier } from './platform-tiers';
import { ApiError, apiErrorFrom } from './api-client';
import type {
  BatchGroup,
  PlatformOwner, OnlineProvider, PaymentCallback, CardDesign, DesignConfig, DeviceGroup, DistributorsReport, LoginAttempt, Outlet,
  AuthUser, BatchLayout, CreatedBatch, CreatedDevice, LiveSession, NasDevice, Page, Plan, Provision, Receipt, Reseller, RotatedSecret,
  Sale, SalesReport, Shift, BulkAction, BulkResult, ImportReport, TrashedSubscriber, Subscriber, SubscriberCreated, SubscriberDetail, SubscriberLedgerEntry, SubscriberSession, SubscriberStatus, SubscriberSummary, Summary,
  AddOn, TopUsage, BillingView, ProviderInvoice, ProviderInvoiceStatus, SignupRequest, SignupStatus, PackageLimits, PackageUsage, MessageLogItem, SubscriberGroup, MessageStatus, ReminderSettings, StaffRole, SubscriberPolicy, CustomerAppSettings,
  BillingAccount, PlatformNotice, SearchResults, TelegramSettings, FaqItem, TicketDetail, TicketPage, TicketStatus, LoginSummary, NetworkUsage, RemoteAccess, VpnReport, Announcement, HotspotSettings, StorefrontSettings, AuditEntry, SubscriberExtension, Expense, FinancialReport, ExpensePage, PlatformOverview, ProviderPayment, ProviderPaymentStatus, Tenant, TenantUser, TopUp, Transaction, UsageHistory, UsageReport, Voucher, VoucherDate, VoucherDetail, VoucherStatus, VoucherSummary, VoucherView, Wallet,
} from './admin-types';

/**
 * Calls the billing API through this site's own server (/api/v1), which adds the signed-in user's token from an
 * httpOnly cookie. The page never holds the token. The header below marks a call as made by this app.
 */
const CSRF = { 'x-portal-request': '1' };

type Query = Record<string, string | number | boolean | undefined | null>;

export function withQuery(path: string, query?: Query): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  const s = params.toString();
  return s ? `${path}?${s}` : path;
}

async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(60_000), credentials: 'same-origin', cache: 'no-store', ...init, headers: { ...CSRF, ...(init.headers as Record<string, string> | undefined) } });
  } catch (e) {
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

const api = <T>(path: string, query?: Query, init?: RequestInit) => call<T>(withQuery(`/api/v1/${path}`, query), init);
const send = <T>(method: string, path: string, body?: unknown, headers?: Record<string, string>, query?: Query) =>
  api<T>(path, query, { method, headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });

// ---- session
export const signIn = (email: string, password: string) => call<{ user: AuthUser; expiresAt: string | null }>('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
export const signOut = () => call<null>('/api/auth/logout', { method: 'POST' });
export const startImpersonation = (input: { tenantId: string; userId?: string; reason: string; allowChanges: boolean }) =>
  call<{ user: AuthUser; expiresAt: string | null }>('/api/auth/impersonate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
export const exitImpersonation = () => call<{ restored: boolean }>('/api/auth/impersonate/exit', { method: 'POST' });
export const getMe = () => call<AuthUser>('/api/auth/me');

// ---- what providers pay the platform owner
export const getBillingAccount = (tenantId?: string) => api<BillingAccount | null>('billing/account', { tenantId });
export const getOwnAccount = () => api<BillingAccount | null>('platform/account');
export const setOwnAccount = (input: { bankName: string; accountName: string; accountNumber: string; note?: string }) => send<BillingAccount>('PUT', 'platform/account', input);
export const listProviderPayments = (status?: ProviderPaymentStatus, tenantId?: string) => api<ProviderPayment[]>('billing/payments', { status, tenantId });
/** The receipt picture is the request body; the rest is in the query, as the API expects. */
export const submitProviderPayment = (input: { invoiceId: string; reference: string; amount: string; note?: string; tenantId?: string }, image: File) =>
  call<ProviderPayment>(withQuery('/api/v1/billing/payments', input), { method: 'POST', headers: { 'content-type': image.type }, body: image });
export const approveProviderPayment = (id: string) => send<ProviderPayment>('POST', `billing/payments/${id}/approve`);
export const rejectProviderPayment = (id: string, reason: string) => send<ProviderPayment>('POST', `billing/payments/${id}/reject`, { reason });
export async function fetchProviderPaymentImage(id: string): Promise<string> {
  const res = await fetch(`/api/v1/billing/payments/${encodeURIComponent(id)}/image`, { credentials: 'same-origin', headers: CSRF });
  if (!res.ok) throw new ApiError(res.status, res.statusText);
  return URL.createObjectURL(await res.blob());
}

// ---- tenants (super admin)
export const getPlatformOverview = () => api<PlatformOverview>('platform/overview');
export const listTenants = () => api<Tenant[]>('tenants');
export const createTenant = (input: { slug: string; name: string; currency?: string; admin: { email: string; password: string } }) => send<Tenant>('POST', 'tenants', input);
export const updateTenant = (id: string, input: Partial<Pick<Tenant, 'name' | 'currency' | 'status'>>) => send<Tenant>('PATCH', `tenants/${id}`, input);

// ---- plans
export type PlanInput = Omit<Plan, 'id' | 'tenantId' | 'isActive' | 'code'> & { code: string; tenantId?: string };
export const listPlans = (tenantId?: string) => api<Plan[]>('plans', { tenantId });
export const createPlan = (input: PlanInput) => send<Plan>('POST', 'plans', input);
export const updatePlan = (id: string, input: Partial<Omit<Plan, 'id' | 'tenantId' | 'code'>>) => send<Plan>('PATCH', `plans/${id}`, input);

// ---- vouchers
export interface VoucherFilter { tenantId?: string; view?: VoucherView; status?: VoucherStatus; planId?: string; batchId?: string; resellerId?: string; q?: string; dateBy?: VoucherDate; from?: string; to?: string }
/** Counts for the filters, whatever the state or view chosen. */
export const getVoucherSummary = (f: VoucherFilter) => api<VoucherSummary>('vouchers/summary', { ...f, view: undefined, status: undefined });
export const listVouchers = (f: VoucherFilter, cursor?: string, limit = 50) => api<Page<Voucher>>('vouchers', { ...f, cursor, limit });
/**
 * The server builds the spreadsheet (UTF-8 with a byte order mark, Khartoum dates, 10 requests a minute per user). A plain link
 * cannot send the sign-in, so it is fetched and saved from here.
 */
export async function exportVouchers(f: VoucherFilter): Promise<{ blob: Blob; filename: string }> {
  let res: Response;
  try {
    res = await fetch(withQuery('/api/v1/vouchers/export', f as Query), { credentials: 'same-origin', cache: 'no-store', headers: CSRF, signal: AbortSignal.timeout(120_000) });
  } catch (e) {
    throw new ApiError(0, e instanceof Error ? e.message : 'Network error');
  }
  if (!res.ok) {
    let body: unknown = null;
    try {
      body = JSON.parse(await res.text());
    } catch {
      /* not JSON */
    }
    throw apiErrorFrom(res.status, body, res.statusText);
  }
  const named = /filename="?([^";]+)"?/i.exec(res.headers.get('content-disposition') ?? '')?.[1];
  return { blob: await res.blob(), filename: named ?? 'vouchers.csv' };
}
export const getVoucher = (code: string) => api<VoucherDetail>(`vouchers/${encodeURIComponent(code)}`);
/** Deletes finished cards: every expired or used-up one (optionally older than some days), or the codes given. */
export const deleteVouchers = (input: { tenantId?: string; codes?: string[]; expired?: boolean; lettered?: boolean; olderThanDays?: number }) =>
  send<{ deleted: number; skipped: { code: string; reason: string }[]; more: boolean }>('POST', 'vouchers/delete', input);
export const sendCards = (input: { tenantId?: string; codes: string[]; phone: string }) => send<MessageLogItem>('POST', 'vouchers/send', input);
export const disableVoucher = (code: string) => send<Voucher>('POST', `vouchers/${encodeURIComponent(code)}/disable`);
export const enableVoucher = (code: string) => send<Voucher>('POST', `vouchers/${encodeURIComponent(code)}/enable`);
/** A new card for a sold one that was never used. Asking twice returns the same card. */
export const reissueVoucher = (code: string) => send<Voucher & { replaces: string; replayed: boolean }>('POST', `vouchers/${encodeURIComponent(code)}/reissue`);
export interface CardImportReport { id: string | null; imported: number; skipped: { code: string; reason: 'invalid' | 'duplicate' | 'exists' }[] }
/** Cards made in another system, with their codes kept. */
export const importCards = (input: { tenantId?: string; planId: string; codes: string[]; resellerId?: string }) => send<CardImportReport>('POST', 'voucher-batches/import', input);
export const createBatch = (input: { tenantId?: string; planId: string; quantity: number; resellerId?: string; layout: BatchLayout; length?: number; prefix?: string }) => send<CreatedBatch>('POST', 'voucher-batches', input);

// ---- payment review
export type ReceiptDecision = Receipt['decision'] | 'ALL';
/** `from` and `to` are Khartoum days (by upload time); `trxId` is exactly 11 Western digits. Waiting receipts come oldest first, the rest newest first. */
export interface ReceiptFilter { tenantId?: string; from?: string; to?: string; trxId?: string }
export const listReceipts = (decision: ReceiptDecision, f: ReceiptFilter = {}, cursor?: string) =>
  api<Page<Receipt>>('payments/receipts', { decision, ...f, cursor, limit: 20 });
export const approveReceipt = (id: string) => send<unknown>('POST', `payments/receipts/${id}/approve`);
export const rejectReceipt = (id: string, reason: string) => send<unknown>('POST', `payments/receipts/${id}/reject`, { reason });
/** The receipt picture, as a blob URL: the endpoint needs the cookie, so an <img src> to the API itself would not work. */
export async function fetchReceiptImage(id: string): Promise<string> {
  const res = await fetch(`/api/v1/payments/receipts/${encodeURIComponent(id)}/image`, { credentials: 'same-origin', headers: CSRF });
  if (!res.ok) throw new ApiError(res.status, res.statusText);
  return URL.createObjectURL(await res.blob());
}
export const getPaymentSettings = (tenantId?: string) => api<import('./admin-types').PaymentSettings>('payments/settings', { tenantId });
export const updatePaymentSettings = (input: import('./admin-types').PaymentSettings & { tenantId?: string }) => send<import('./admin-types').PaymentSettings>('PUT', 'payments/settings', input);

// ---- sessions, devices
export const listSessions = (f: { tenantId?: string; state: 'open' | 'closed'; username?: string }, cursor?: string) => api<Page<LiveSession>>('sessions', { ...f, cursor, limit: 50 });
export const disconnectSession = (id: string) => send<{ commandId: string; status: string }>('POST', `sessions/${id}/disconnect`);
export const listNas = (tenantId?: string) => api<NasDevice[]>('nas', { tenantId });
export interface DeviceInput { shortname: string; tunnelIp?: string; wgPublicKey?: string; description?: string; apiUser?: string; apiPassword?: string; apiPort?: number; groupId?: string; tenantId?: string }
export const createNas = (input: DeviceInput) => send<CreatedDevice>('POST', 'nas', input);
export type DeviceChanges = Partial<{ shortname: string; description: string | null; apiUser: string | null; apiPassword: string | null; apiPort: number; wgPublicKey: string; isActive: boolean; groupId: string | null }>;
/** Any of the fields, at least one. The tunnel address cannot be changed. */
export const updateNas = (id: number, changes: DeviceChanges) => send<NasDevice>('PATCH', `nas/${id}`, changes);
export const deleteNas = (id: number) => send<unknown>('DELETE', `nas/${id}`);
export const rotateNasSecret = (id: number) => send<RotatedSecret>('POST', `nas/${id}/rotate-secret`);
export const getProvision = (id: number) => api<Provision>(`nas/${id}/provision`);

// ---- resellers, wallet, ledger
export const listResellers = (tenantId?: string) => api<Reseller[]>('resellers', { tenantId });
export const createReseller = (input: { tenantId?: string; name: string; phone?: string; creditLimit: string; discountPct: string; user: { email: string; password: string } }) => send<Reseller>('POST', 'resellers', input);
export const updateReseller = (id: string, input: Partial<Pick<Reseller, 'name' | 'phone' | 'creditLimit' | 'discountPct' | 'isActive'>>) => send<Reseller>('PATCH', `resellers/${id}`, input);
export const adjustWallet = (resellerId: string, input: { amount: string; reason: string }, key: string) => send<Transaction>('POST', `resellers/${resellerId}/adjustments`, input, { 'idempotency-key': key });
export const listTransactions = (f: { tenantId?: string; resellerId?: string; userId?: string; type?: Transaction['type'] }, cursor?: string, limit = 50) => api<Page<Transaction>>('transactions', { ...f, cursor, limit });
export const getWallet = () => api<Wallet>('wallet');
export interface SaleInput { planId: string; quantity: number; layout: BatchLayout; tender?: { method: 'CASH'; received: string } }
export const sell = (input: SaleInput, key: string) => send<Sale>('POST', 'pos/sales', input, { 'idempotency-key': key });
export const refundSale = (id: string) => send<Transaction>('POST', `sales/${id}/refund`);

// ---- shifts (a cashier's till: one open at a time)
export const openShift = (input: { openingFloat?: string; notes?: string }) => send<Shift>('POST', 'pos/shifts/open', input);
export const closeShift = (id: string, input: { countedCash: string; notes?: string }) => send<Shift>('POST', `pos/shifts/${id}/close`, input);
/** The user's open shift, or null (the API answers 404 NO_OPEN_SHIFT when there is none). */
export async function currentShift(): Promise<Shift | null> {
  try {
    return await api<Shift>('pos/shifts/current');
  } catch (e) {
    if (e instanceof ApiError && e.code === 'NO_OPEN_SHIFT') return null;
    throw e;
  }
}
export interface ShiftFilter { tenantId?: string; status?: 'OPEN' | 'CLOSED'; userId?: string; from?: string; to?: string }
export const listShifts = (f: ShiftFilter, cursor?: string) => api<Page<Shift>>('pos/shifts', { ...f, cursor, limit: 20 });

// ---- reseller top-up: pay by Bankak, send the receipt, wait for approval (the receipt upload and status poll are public, see api-client)
export const startTopUp = (amount: string) => send<TopUp>('POST', 'wallet/topups', { amount });

// ---- users
export const listUsers = (tenantId?: string) => api<TenantUser[]>('users', { tenantId });

export const changePassword = (currentPassword: string, newPassword: string) => send<null>('POST', 'auth/change-password', { currentPassword, newPassword });

// ---- reports
export const getSummary = (tenantId?: string) => api<Summary>('reports/summary', { tenantId });
export const getSales = (f: { tenantId?: string; from?: string; to?: string }) => api<SalesReport>('reports/sales', f);
export const getUsage = (f: { tenantId?: string; from?: string; to?: string }) => api<UsageReport>('reports/usage', f);

// ---- subscribers
export interface SubscriberFilter { tenantId?: string; status?: SubscriberStatus; planId?: string; resellerId?: string; groupId?: string; ungrouped?: boolean; q?: string; online?: boolean; debtors?: boolean; expiringInDays?: number }
export const listSubscribers = (f: SubscriberFilter, cursor?: string, limit = 50) => api<Page<Subscriber>>('subscribers', { ...f, cursor, limit });
export const getSubscriberSummary = (tenantId?: string) => api<SubscriberSummary>('subscribers/summary', { tenantId });
export const getSubscriber = (id: string) => api<SubscriberDetail>(`subscribers/${id}`);
export interface SubscriberInput { username: string; fullName: string; planId: string; service?: 'PPPOE' | 'HOTSPOT'; password?: string; phone?: string; address?: string; notes?: string; staticIp?: string; boundMac?: string; activate?: boolean; tenantId?: string }
export const createSubscriber = (input: SubscriberInput, key: string) => send<SubscriberCreated>('POST', 'subscribers', input, { 'idempotency-key': key });
export type SubscriberChanges = Partial<{ fullName: string; phone: string | null; address: string | null; notes: string | null; staticIp: string | null; boundMac: string | null; planId: string; autoRenew: boolean; groupId: string | null }>;
export const updateSubscriber = (id: string, changes: SubscriberChanges) => send<Subscriber>('PATCH', `subscribers/${id}`, changes);
export interface RenewInput { periods?: number; planId?: string; payWith?: 'BALANCE'; allowDebt?: boolean; tender?: { method: 'CASH'; received: string } }
export const renewSubscriber = (id: string, input: RenewInput, key: string) => send<{ subscriber: Subscriber; transactionId: string; total: string; retailTotal: string }>('POST', `subscribers/${id}/renew`, input, { 'idempotency-key': key });
export const topUpSubscriber = (id: string, input: { amount: string; method?: 'CASH' | 'TRANSFER'; note?: string }, key: string) => send<unknown>('POST', `subscribers/${id}/balance`, input, { 'idempotency-key': key });
export const addSubscriberDebt = (id: string, input: { amount: string; note?: string }, key: string) => send<unknown>('POST', `subscribers/${id}/debt`, input, { 'idempotency-key': key });
export const setSubscriberExpiry = (id: string, expiresAt: string) => send<Subscriber>('POST', `subscribers/${id}/expiry`, { expiresAt });
export const disableSubscriber = (id: string) => send<Subscriber>('POST', `subscribers/${id}/disable`);
export const enableSubscriber = (id: string) => send<Subscriber>('POST', `subscribers/${id}/enable`);
export const disconnectSubscriber = (id: string) => send<{ queued: number }>('POST', `subscribers/${id}/disconnect`);
export const resetSubscriberPassword = (id: string, password?: string) => send<{ password: string }>('POST', `subscribers/${id}/password`, password ? { password } : {});
export const deleteSubscriber = (id: string) => send<{ deleted: boolean }>('DELETE', `subscribers/${id}`);
export const refundSubscriberCharge = (id: string, transactionId: string) => send<{ subscriber: Subscriber }>('POST', `subscribers/${id}/charges/${transactionId}/refund`);
export const getSubscriberLedger = (id: string, cursor?: string) => api<{ balance: string; items: SubscriberLedgerEntry[]; nextCursor: string | null }>(`subscribers/${id}/ledger`, { cursor, limit: 20 });
export const getUsageHistory = (id: string, from?: string, to?: string) => api<UsageHistory>(`subscribers/${id}/usage-history`, { from, to });
export const listSubscriberSessions = (id: string, cursor?: string) => api<{ items: SubscriberSession[]; nextCursor: string | null }>(`subscribers/${id}/sessions`, { cursor, limit: 25 });
export async function exportSubscriberSessions(id: string): Promise<{ blob: Blob; filename: string }> {
  let res: Response;
  try {
    res = await fetch(`/api/v1/subscribers/${encodeURIComponent(id)}/sessions/export`, { credentials: 'same-origin', cache: 'no-store', headers: CSRF, signal: AbortSignal.timeout(120_000) });
  } catch (e) {
    throw new ApiError(0, e instanceof Error ? e.message : 'Network error');
  }
  if (!res.ok) throw apiErrorFrom(res.status, null, res.statusText);
  const named = /filename="?([^";]+)"?/i.exec(res.headers.get('content-disposition') ?? '')?.[1];
  return { blob: await res.blob(), filename: named ?? 'sessions.csv' };
}
export const importSubscribers = (input: { csv: string; planId?: string; createGroups?: boolean; dryRun: boolean; tenantId?: string }) => send<ImportReport>('POST', 'subscribers/import', input);

// ---- settings: subscriber policies, customer app, reminders, staff roles
export const getSubscriberPolicy = (tenantId?: string) => api<SubscriberPolicy>('settings/subscribers', { tenantId });
export const getSubscriberPolicyPreview = (tenantId?: string) => api<{ wouldSuspend: number; wouldDelete: number }>('settings/subscribers/preview', { tenantId });
export const updateSubscriberPolicy = (input: { tenantId?: string; expiryHour?: number | null; stopDebtors?: Partial<SubscriberPolicy['stopDebtors']>; deleteExpired?: Partial<SubscriberPolicy['deleteExpired']> }) => send<SubscriberPolicy>('PATCH', 'settings/subscribers', input);
export const getCustomerApp = (tenantId?: string) => api<CustomerAppSettings>('settings/customer-app', { tenantId });
export const updateCustomerApp = (input: Partial<CustomerAppSettings> & { tenantId?: string }) => send<CustomerAppSettings>('PATCH', 'settings/customer-app', input);
export const getReminders = (tenantId?: string) => api<ReminderSettings>('settings/reminders', { tenantId });
export interface ReminderChanges {
  tenantId?: string;
  enabled?: boolean;
  provider?: 'webhook' | 'twilio' | null;
  countryCode?: string;
  webhook?: { url?: string | null; secret?: string | null };
  twilio?: { accountSid?: string | null; from?: string | null; channel?: 'sms' | 'whatsapp'; authToken?: string | null };
  triggers?: { expirySoon?: { enabled?: boolean; daysBefore?: number }; expired?: { enabled?: boolean }; debtSuspended?: { enabled?: boolean } };
  templates?: Partial<Record<'expirySoon' | 'expired' | 'debtSuspended', string | null>>;
  cardTemplate?: string | null;
}
export const updateReminders = (input: ReminderChanges) => send<ReminderSettings>('PATCH', 'settings/reminders', input);
export const testReminder = (input: { tenantId?: string; phone: string; text?: string }) => send<MessageLogItem>('POST', 'settings/reminders/test', input);
export const listMessages = (f: { tenantId?: string; status?: MessageStatus }, cursor?: string) => api<Page<MessageLogItem>>('messages', { ...f, cursor, limit: 20 });
export const retryMessage = (id: string, tenantId?: string) => send<MessageLogItem>('POST', `messages/${id}/retry`, undefined, undefined, { tenantId });
export const listStaffRoles = (tenantId?: string) => api<StaffRole[]>('staff-roles', { tenantId });
export const listPermissions = () => api<{ key: string; description: string }[]>('staff-roles/permissions');
export const createStaffRole = (input: { tenantId?: string; name: string; description?: string; permissions: string[] }) => send<StaffRole>('POST', 'staff-roles', input);
export const updateStaffRole = (id: string, input: { name?: string; description?: string | null; permissions?: string[] }) => send<StaffRole>('PATCH', `staff-roles/${id}`, input);
export const deleteStaffRole = (id: string) => send<null>('DELETE', `staff-roles/${id}`);
export const setUserRole = (id: string, staffRoleId: string | null) => send<TenantUser>('PATCH', `users/${id}`, { staffRoleId });
export const listGroups = (tenantId?: string) => api<SubscriberGroup[]>('subscriber-groups', { tenantId });
export const createGroup = (input: { tenantId?: string; name: string; notes?: string }) => send<SubscriberGroup>('POST', 'subscriber-groups', input);
export const updateGroup = (id: string, input: { name?: string; notes?: string | null }) => send<SubscriberGroup>('PATCH', `subscriber-groups/${id}`, input);
export const deleteGroup = (id: string) => send<{ deleted: boolean; released: number }>('DELETE', `subscriber-groups/${id}`);
export const bulkSubscribers = (action: BulkAction, ids: string[], key: string, extra: { periods?: number; tenantId?: string } = {}) =>
  send<BulkResult>('POST', 'subscribers/bulk', { action, ids, ...extra }, { 'idempotency-key': key });
export const listTrash = (q: string, cursor?: string, tenantId?: string) => api<{ retentionDays: number; items: TrashedSubscriber[]; nextCursor: string | null }>('subscribers/trash', { q, cursor, limit: 50, tenantId });
export const restoreFromTrash = (ids: string[], tenantId?: string) => send<BulkResult>('POST', 'subscribers/trash/restore', { ids, tenantId });
export const purgeTrash = (input: { ids: string[] } | { all: true }, tenantId?: string) => send<BulkResult>('POST', 'subscribers/trash/purge', { ...input, tenantId });

// ---- add-ons and top usage
export const listAddOns = (tenantId?: string) => api<AddOn[]>('addons', { tenantId });
export const createAddOn = (input: { tenantId?: string; code: string; name: string; price: string; extraMiB: number | null; extraSeconds: number | null }) => send<AddOn>('POST', 'addons', input);
export const updateAddOn = (id: string, input: Partial<Pick<AddOn, 'name' | 'price' | 'extraMiB' | 'extraSeconds' | 'isActive'>>) => send<AddOn>('PATCH', `addons/${id}`, input);
export const buyAddOn = (subscriberId: string, input: { addOnId: string; payWith?: 'BALANCE'; allowDebt?: boolean }, key: string) => send<{ addOn: Pick<AddOn, 'id' | 'code' | 'name' | 'extraMiB' | 'extraSeconds'> }>('POST', `subscribers/${subscriberId}/addons`, input, { 'idempotency-key': key });
export const getTopUsage = (f: { tenantId?: string; from?: string; to?: string; sort?: 'bytes' | 'seconds'; limit?: number }) => api<TopUsage>('reports/subscribers/top-usage', f);

// ---- provider sign-up requests (super admin)
export const listSignupRequests = (status?: SignupStatus) => api<SignupRequest[]>('signup-requests', { status });
export const updateSignupRequest = (id: string, input: { status?: SignupStatus; note?: string | null }) => send<SignupRequest>('PATCH', `signup-requests/${id}`, input);

// ---- package limits
export const getLimits = (tenantId?: string) => api<PackageUsage>('limits', { tenantId });
export const setTenantLimits = (tenantId: string, input: PackageLimits) => send<PackageUsage>('PUT', `tenants/${tenantId}/limits`, input);

// ---- provider billing
export const getBilling = (tenantId?: string) => api<BillingView>('billing', { tenantId });
export const listProviderInvoices = (status?: ProviderInvoiceStatus) => api<ProviderInvoice[]>('provider-invoices', { status });
export const payProviderInvoice = (id: string, input: { method: string; reference?: string; note?: string }) => send<ProviderInvoice & { suspensionLifted: boolean }>('POST', `provider-invoices/${id}/pay`, input);
export const voidProviderInvoice = (id: string) => send<ProviderInvoice>('POST', `provider-invoices/${id}/void`, {});
export const setTenantBilling = (tenantId: string, input: { tier: string; price?: number; graceDays?: number; autoInvoice?: boolean; applyLimits?: boolean }) => send<BillingView>('PUT', `tenants/${tenantId}/billing`, input);

// ---- sales outlets
export const listOutlets = (tenantId?: string) => api<Outlet[]>('outlets', { tenantId });
export const createOutlet = (input: { tenantId?: string; name: string; phone?: string; address?: string; notes?: string }) => send<Outlet>('POST', 'outlets', input);
export const updateOutlet = (id: string, input: Partial<Pick<Outlet, 'name' | 'phone' | 'address' | 'notes' | 'isActive'>>) => send<Outlet>('PATCH', `outlets/${id}`, input);
export const deleteOutlet = (id: string) => send<{ deleted: boolean; releasedBatches: number }>('DELETE', `outlets/${id}`);

// ---- login attempts
export const listLoginAttempts = (f: { tenantId?: string; username?: string; result?: 'accepted' | 'rejected'; from?: string; to?: string }, cursor?: string) =>
  api<Page<LoginAttempt>>('logs/logins', { ...f, cursor, limit: 50 });

export const getDistributorsReport = (f: { tenantId?: string; from?: string; to?: string }) => api<DistributorsReport>('reports/distributors', f);

// ---- router groups
export const listNasGroups = (tenantId?: string) => api<DeviceGroup[]>('nas-groups', { tenantId });
export const createNasGroup = (input: { tenantId?: string; name: string; notes?: string }) => send<DeviceGroup>('POST', 'nas-groups', input);
export const updateNasGroup = (id: string, input: { name?: string; notes?: string | null }) => send<DeviceGroup>('PATCH', `nas-groups/${id}`, input);
export const deleteNasGroup = (id: string) => send<{ deleted: boolean; released: number }>('DELETE', `nas-groups/${id}`);

// ---- card print designs
export const listCardDesigns = (tenantId?: string) => api<CardDesign[]>('card-designs', { tenantId });
export const createCardDesign = (input: { tenantId?: string; name: string; layout: BatchLayout; config: DesignConfig; isDefault: boolean }) => send<CardDesign>('POST', 'card-designs', input);
export const updateCardDesign = (id: string, input: Partial<{ name: string; layout: BatchLayout; config: DesignConfig; isDefault: boolean }>) => send<CardDesign>('PATCH', `card-designs/${id}`, input);
export const deleteCardDesign = (id: string) => send<unknown>('DELETE', `card-designs/${id}`);
/** The sample cards of a design as an HTML page, to show in a sandboxed frame. */
export async function fetchCardDesignPreview(id: string): Promise<string> {
  const res = await fetch(`/api/v1/card-designs/${encodeURIComponent(id)}/preview`, { credentials: 'same-origin', cache: 'no-store', headers: CSRF });
  if (!res.ok) throw apiErrorFrom(res.status, null, res.statusText);
  return res.text();
}

export const listBatchGroups = (tenantId?: string, cursor?: string) => api<Page<BatchGroup>>('voucher-batches', { tenantId, cursor, limit: 20 });
export const addCardsToGroup = (id: string, quantity: number) => send<{ id: string; added: number; codes: string[] }>('POST', `voucher-batches/${id}/cards`, { quantity });
export const deleteCardGroup = (id: string) => send<{ id: string; deleted: number; skipped: number; groupRemoved: boolean }>('DELETE', `voucher-batches/${id}`);
export const resetGroup = (id: string) => send<{ id: string; reset: number; skipped: number }>('POST', `voucher-batches/${id}/reset`);
export const addDataToGroup = (id: string, gigabytes: number) => send<{ id: string; gigabytes: number; topped: number; skipped: number }>('POST', `voucher-batches/${id}/data`, { gigabytes });
/** The cards of a batch laid out with a design (or the provider's default), as an HTML page ready to print. */
export async function fetchBatchPrintPage(batchId: string, designId?: string): Promise<string> {
  const res = await fetch(`/api/v1/batches/${encodeURIComponent(batchId)}/print${designId ? `?designId=${encodeURIComponent(designId)}` : ''}`, { credentials: 'same-origin', cache: 'no-store', headers: CSRF });
  if (!res.ok) throw apiErrorFrom(res.status, null, res.statusText);
  return res.text();
}

/** The cards of a batch as a PDF file, laid out with a design (or the provider's default). */
export async function fetchBatchPdf(batchId: string, designId?: string): Promise<Blob> {
  const res = await fetch(`/api/v1/batches/${encodeURIComponent(batchId)}/pdf${designId ? `?designId=${encodeURIComponent(designId)}` : ''}`, { credentials: 'same-origin', cache: 'no-store', headers: CSRF });
  if (!res.ok) throw apiErrorFrom(res.status, null, res.statusText);
  return res.blob();
}

// ---- online payment gateway
export const getOnlineProvider = (tenantId?: string) => api<OnlineProvider>('payments/provider', { tenantId });
/** Turns a provider on or rotates its secret; the secret is in this answer only. */
export const setOnlineProvider = (provider: string, tenantId?: string) => send<{ provider: string; secret: string; webhookPath: string }>('PUT', 'payments/provider', { provider, tenantId });
export const removeOnlineProvider = (tenantId?: string) => send<OnlineProvider>('DELETE', withQuery('payments/provider', { tenantId }));
export const listPaymentCallbacks = (f: { tenantId?: string; status?: string }, cursor?: string) => api<Page<PaymentCallback>>('payments/callbacks', { ...f, cursor, limit: 20 });

// ---- moving and deleting a provider
export const listPlatformOwners = () => api<PlatformOwner[]>('tenants/owners');
export const moveTenant = (id: string, ownerId: string) => send<Tenant>('PATCH', `tenants/${id}`, { ownerId });
export const deleteTenant = (id: string) => send<{ deleted: boolean }>('DELETE', `tenants/${id}`);

// ---- expenses
export const listExpenses = (q: { tenantId?: string; category?: string; from?: string; to?: string }, cursor?: string) => api<ExpensePage>('expenses', { ...q, cursor, limit: 50 });
export const createExpense = (input: { tenantId?: string; category: string; amount: string; note?: string; spentOn?: string }) => send<Expense>('POST', 'expenses', input);
export const updateExpense = (id: string, input: Partial<{ category: string; amount: string; note: string | null; spentOn: string }>) => send<Expense>('PATCH', `expenses/${id}`, input);
export const deleteExpense = (id: string) => send<{ deleted: boolean }>('DELETE', `expenses/${id}`);
export const getFinancialReport = (q: { tenantId?: string; from: string; to: string }) => api<FinancialReport>('reports/financial', q);
export const listAuditLogs = (q: { tenantId?: string; entity?: string; action?: string; from?: string; to?: string }, cursor?: string) => api<Page<AuditEntry>>('audit-logs', { ...q, cursor, limit: 50 });

// ---- temporary extensions
export const listExtensions = (subscriberId: string) => api<Page<SubscriberExtension>>('subscriber-extensions', { subscriberId, limit: 20 });
export const grantExtension = (subscriberId: string, input: { days: number; reason?: string }) => send<SubscriberExtension>('POST', `subscribers/${subscriberId}/extensions`, input);
export const cancelExtension = (subscriberId: string, extensionId: string) => send<SubscriberExtension>('POST', `subscribers/${subscriberId}/extensions/${extensionId}/cancel`);

// ---- hotspot page, announcements and the public store
export const getHotspot = (tenantId?: string) => api<HotspotSettings>('settings/hotspot', { tenantId });
export const updateHotspot = (input: Partial<HotspotSettings> & { tenantId?: string }) => send<HotspotSettings>('PATCH', 'settings/hotspot', input);
/** The RouterOS script that lets the hotspot reach the listed hosts before login. */
export async function getWalledGardenScript(tenantId?: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(withQuery('/api/v1/settings/hotspot/walled-garden.rsc', { tenantId }), { credentials: 'same-origin', cache: 'no-store', headers: CSRF, signal: AbortSignal.timeout(30_000) });
  } catch (e) {
    throw new ApiError(0, e instanceof Error ? e.message : 'Network error');
  }
  if (!res.ok) throw apiErrorFrom(res.status, null, res.statusText);
  return res.text();
}
export const listAnnouncements = (tenantId?: string) => api<Announcement[]>('hotspot-announcements', { tenantId });
export const createAnnouncement = (input: { tenantId?: string; title: string; body: string; startsAt?: string; endsAt?: string }) => send<Announcement>('POST', 'hotspot-announcements', input);
export const updateAnnouncement = (id: string, input: Partial<{ title: string; body: string; startsAt: string | null; endsAt: string | null; isActive: boolean }>) => send<Announcement>('PATCH', `hotspot-announcements/${id}`, input);
export const deleteAnnouncement = (id: string) => send<{ deleted: boolean }>('DELETE', `hotspot-announcements/${id}`);
export const getStorefront = (tenantId?: string) => api<StorefrontSettings>('settings/storefront', { tenantId });
export const updateStorefront = (input: Partial<StorefrontSettings> & { tenantId?: string }) => send<StorefrontSettings>('PATCH', 'settings/storefront', input);

// ---- monitoring and remote Winbox
export const getVpnReport = (tenantId?: string) => api<VpnReport>('monitoring/vpn', { tenantId });
export const getNetworkUsage = (q: { tenantId?: string; from?: string; to?: string }) => api<NetworkUsage>('monitoring/network', q);
export const getLoginSummary = (q: { tenantId?: string; from?: string; to?: string }) => api<LoginSummary>('logs/logins/summary', q);
/** The platform owner switches Winbox access to a router on, for a while. */
export const setRemoteAccess = (deviceId: number, input: { enabled: boolean; minutes?: number }) => send<RemoteAccess>('PUT', `nas/${deviceId}/remote-access`, input);

// ---- support tickets and the FAQ
export const listTickets = (q: { tenantId?: string; status?: TicketStatus }, cursor?: string) => api<TicketPage>('support/tickets', { ...q, cursor, limit: 30 });
export const getTicket = (id: string) => api<TicketDetail>(`support/tickets/${id}`);
export const replyTicket = (id: string, body: string) => send<TicketDetail>('POST', `support/tickets/${id}/reply`, { body });
export const closeTicket = (id: string) => send<TicketDetail>('POST', `support/tickets/${id}/close`);
export const reopenTicket = (id: string) => send<TicketDetail>('POST', `support/tickets/${id}/reopen`);
export const listFaq = (tenantId?: string) => api<FaqItem[]>('faq', { tenantId });
export const createFaq = (input: { tenantId?: string; question: string; answer: string; sortOrder?: number; isActive?: boolean }) => send<FaqItem>('POST', 'faq', input);
export const updateFaq = (id: string, input: Partial<Omit<FaqItem, 'id'>>) => send<FaqItem>('PATCH', `faq/${id}`, input);
export const deleteFaq = (id: string) => send<{ deleted: boolean }>('DELETE', `faq/${id}`);

// ---- Telegram alerts for staff
export const getTelegram = (tenantId?: string) => api<TelegramSettings>('settings/telegram', { tenantId });
export const updateTelegram = (input: { tenantId?: string; enabled?: boolean; botToken?: string | null; chatId?: string | null; events?: Partial<TelegramSettings['events']> }) => send<TelegramSettings>('PATCH', 'settings/telegram', input);
export const testTelegram = (tenantId?: string) => send<{ ok: boolean; error: string | null }>('POST', 'settings/telegram/test', { tenantId });

// ---- search
export const searchAll = (q: string, tenantId?: string) => api<SearchResults>('search', { q, tenantId });

// ---- notices from the platform owner
export const listLiveNotices = () => api<PlatformNotice[]>('notices');
export const listAllNotices = () => api<PlatformNotice[]>('platform/notices');
export const createNotice = (input: { title: string; body: string; startsAt?: string; endsAt?: string }) => send<PlatformNotice>('POST', 'platform/notices', input);
export const updateNotice = (id: string, input: Partial<{ title: string; body: string; startsAt: string | null; endsAt: string | null; isActive: boolean }>) => send<PlatformNotice>('PATCH', `platform/notices/${id}`, input);
export const deleteNotice = (id: string) => send<{ deleted: boolean }>('DELETE', `platform/notices/${id}`);

// ---- the packages the platform sells
export const listAllTiers = () => api<PlatformTier[]>('platform/tiers/all');
export const saveTier = (code: string, input: Omit<PlatformTier, 'code' | 'price'> & { price: number }) => send<PlatformTier>('PUT', `platform/tiers/${encodeURIComponent(code)}`, input);
