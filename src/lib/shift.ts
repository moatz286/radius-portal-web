import type { Transaction } from './admin-types';
import { khartoumDay } from './khartoum';

export interface ShiftSale {
  tx: Transaction;
  quantity: number;
  /** What the customers paid at the counter: the plan's price times the number of vouchers. */
  retail: string;
  refunded: boolean;
}

export interface ShiftTotals {
  sales: ShiftSale[];
  /** Sales that stand (not refunded). */
  count: number;
  vouchers: number;
  /** Cash taken from customers at the plan's price, for sales that stand. */
  retail: string;
  /** What those sales cost the wallet, after the reseller's discount. */
  walletCost: string;
}

const cents = (s: string) => Math.round(Number(s) * 100);
const money = (c: number) => (c / 100).toFixed(2);

/** One Khartoum day of a reseller's sales, from the transaction list. A refunded sale is listed but not counted. */
export function shiftTotals(transactions: Transaction[], day: string): ShiftTotals {
  const today = transactions.filter((t) => khartoumDay(new Date(t.createdAt)) === day);
  const refundedIds = new Set(transactions.filter((t) => t.type === 'REFUND' && t.meta?.refundOf).map((t) => t.meta!.refundOf!));
  const sales = today
    .filter((t) => t.type === 'VOUCHER_SALE' && t.status === 'SUCCEEDED')
    .map<ShiftSale>((tx) => {
      const quantity = tx.meta?.quantity ?? 0;
      return { tx, quantity, retail: money(cents(tx.meta?.unitPrice ?? '0') * quantity), refunded: refundedIds.has(tx.id) };
    });
  const standing = sales.filter((s) => !s.refunded);
  return {
    sales,
    count: standing.length,
    vouchers: standing.reduce((n, s) => n + s.quantity, 0),
    retail: money(standing.reduce((n, s) => n + cents(s.retail), 0)),
    walletCost: money(standing.reduce((n, s) => n + Math.abs(cents(s.tx.amount)), 0)),
  };
}

/** The price the customer pays and what the wallet is charged, for a quantity of one plan. Rounds half up, as the API does. */
export function quote(unitPrice: string, quantity: number, discountPct: string): { retail: string; walletCost: string } {
  const retail = cents(unitPrice) * quantity;
  const discount = Math.round(Number(discountPct) * 100); // hundredths of a percent
  const cost = Math.floor((retail * (10_000 - discount) + 5_000) / 10_000);
  return { retail: money(retail), walletCost: money(cost) };
}
