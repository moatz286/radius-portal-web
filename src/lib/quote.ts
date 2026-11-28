import { cents, fromCents } from './money';

/** The price the customer pays and what the wallet is charged, for a quantity of one plan. Rounds half up, as the API does. */
export function quote(unitPrice: string, quantity: number, discountPct: string): { retail: string; walletCost: string } {
  const retail = cents(unitPrice) * quantity;
  const discount = Math.round(Number(discountPct) * 100); // hundredths of a percent
  const cost = Math.floor((retail * (10_000 - discount) + 5_000) / 10_000);
  return { retail: fromCents(retail), walletCost: fromCents(cost) };
}
