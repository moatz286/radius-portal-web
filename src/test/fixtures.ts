import type { NasDevice, Plan, Receipt, Reseller, Sale, Shift, Transaction, Voucher } from '@/lib/admin-types';

/** Payloads shaped like the examples in radius-billing-core/docs/frontend-api.md and devices.md. */

export const plan = (over: Partial<Plan> = {}): Plan => ({
  id: 'p1', tenantId: 't1', code: 'WEEK', name: 'Weekly', price: '1000.00', validitySeconds: 604_800, uptimeSeconds: null, dataMiB: null,
  downKbps: 2048, upKbps: 512, simultaneousUse: 1, macBind: false, idleTimeout: null, interimInterval: 300, isActive: true, ...over,
});

export const voucher = (over: Partial<Voucher> = {}): Voucher => ({
  id: 'v1', code: 'ABCD2345', status: 'UNUSED', planId: 'p1', planCode: 'WEEK', planName: 'Weekly', batchId: 'b1', resellerId: 'r1',
  resellerName: 'Kiosk One', soldAt: null, activatedAt: null, expiresAt: null, createdAt: '2026-11-27T10:00:00.000Z', ...over,
});

export const transaction = (over: Partial<Transaction> = {}): Transaction => ({
  id: 'tx1', type: 'VOUCHER_SALE', status: 'SUCCEEDED', amount: '-1800.00', balanceAfter: '98200.00', resellerId: 'r1', batchId: 'b1',
  createdBy: 'u2', shiftId: 's1', createdAt: '2026-11-27T10:00:00.000Z',
  meta: { planId: 'p1', planCode: 'WEEK', quantity: 2, unitPrice: '1000.00', discountPct: '10.00', retailTotal: '2000.00', walletCost: '1800.00', direct: false,
    tender: { method: 'CASH', received: '3000.00', change: '1000.00' } },
  ...over,
});

export const receipt = (over: Partial<Receipt> = {}): Receipt => ({
  id: 'r1', claimedTrxId: '20000000001', decision: 'PENDING', rejectReason: null,
  checks: [{ code: 'amount_exact', result: 'pass', detail: 'ok' }, { code: 'trx_unused', result: 'unverified', detail: '' }, { code: 'to_account', result: 'fail', detail: 'different account' }],
  parsed: { trxId: '20000000001', amountMinor: 150_000, localDate: '2026-11-27', localTime: '12:00:00', occurredAt: null, fromAccount: '1', toAccount: '1113022339320001', status: 'SUCCESS', issues: [] },
  uploadedAt: '2026-11-27T10:00:00.000Z', reviewedAt: null, reviewedBy: null, imageUrl: '/payments/receipts/r1/image',
  plan: { id: 'p1', code: 'WEEK', name: 'Weekly' }, customerMac: 'AA:BB:CC:DD:EE:01',
  reference: { id: 'ref1', code: 'K7M2QX', kind: 'ONLINE_SALE', amount: '1500.00', status: 'AWAITING_REVIEW', expiresAt: '2026-11-28T10:00:00.000Z' },
  ...over,
});

export const shift = (over: Partial<Shift> = {}): Shift => ({
  id: 's1', status: 'OPEN', openedAt: '2026-11-27T08:00:00.000Z', closedAt: null, notes: null,
  cashier: { id: 'u2', email: 'kiosk@x.test', resellerName: 'Kiosk One' }, openingFloat: '1000.00',
  totals: { salesCount: 1, vouchersSold: 2, retailTotal: '2000.00', walletCost: '1800.00', refundCount: 0, refunds: '0.00', cashTotal: '2000.00', cashRefunds: '0.00' },
  expectedCash: '3000.00', countedCash: null, variance: null, ...over,
});

export const closedShift = (over: Partial<Shift> = {}): Shift => shift({ status: 'CLOSED', closedAt: '2026-11-27T16:00:00.000Z', countedCash: '2950.00', variance: '-50.00', ...over });

export const sale = (over: Partial<Sale> = {}): Sale => ({
  transactionId: 'tx1', batchId: 'b1', total: '1800.00', retailTotal: '2000.00', tender: { method: 'CASH', received: '3000.00', change: '1000.00' },
  balance: '98200.00', layout: 'T80', shiftId: 's1', plan: { id: 'p1', code: 'WEEK', name: 'Weekly', price: '1000.00' }, codes: ['ABCD2345', 'EFGH6789'], ...over,
});

export const reseller = (over: Partial<Reseller> = {}): Reseller => ({
  id: 'r1', tenantId: 't1', parentId: null, name: 'Kiosk One', phone: null, balance: '98200.00', creditLimit: '0.00', available: '98200.00', discountPct: '10.00', isActive: true, ...over,
});

export const device = (over: Partial<NasDevice> = {}): NasDevice => ({
  id: 7, tenantId: 't1', shortname: 'Branch router', tunnelIp: '10.200.1.2', wgPublicKey: 'A'.repeat(43) + '=', description: 'Omdurman', apiUser: 'billing', hasApiPassword: true,
  apiPort: 8729, isActive: true, lastSeenAt: null, health: { status: 'unknown', reason: 'no_data' }, lastAccountingAt: null, openSessions: 0, failedCommands: 0,
  probe: { at: null, ok: null, error: null, version: null, board: null, uptimeSeconds: null, cpuLoad: null }, ...over,
});

export const user = (over: Record<string, unknown> = {}) => ({
  id: 'u2', email: 'kiosk@x.test', role: 'RESELLER', tenantId: 't1', resellerId: 'r1', locale: 'ar', isActive: true, lastLoginAt: null, ...over,
});

export const subscriber = (over: Partial<import('@/lib/admin-types').Subscriber> = {}): import('@/lib/admin-types').Subscriber => ({
  id: '11111111-1111-4111-8111-111111111111', username: 'ali.home', fullName: 'Ali Hassan', phone: '0912345678', address: null, notes: null, service: 'PPPOE', status: 'ACTIVE',
  planId: 'p1', planCode: 'WEEK', planName: 'Weekly', resellerId: null, resellerName: null, groupId: null, groupName: null, staticIp: null, boundMac: null,
  activatedAt: '2026-11-20T10:00:00.000Z', expiresAt: '2026-12-20T10:00:00.000Z', balance: '0.00', debtSince: null, disabledReason: null, autoRenew: false, autoRenewError: null,
  daysLeft: 12, createdAt: '2026-11-20T10:00:00.000Z', online: false, usage: { seconds: 0, bytes: 0, lastSessionAt: null }, ...over,
});

export const subscriberDetail = (over: Partial<import('@/lib/admin-types').SubscriberDetail> = {}): import('@/lib/admin-types').SubscriberDetail => ({
  ...subscriber(), throttled: false, recentSessions: [], renewals: [], ...over,
});
