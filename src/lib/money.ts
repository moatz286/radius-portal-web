/** Money is kept as text from the API and worked on in whole piastres (1/100), never as floating point. */
export function cents(amount: string): number {
  const negative = amount.startsWith('-');
  const [whole, frac = ''] = (negative ? amount.slice(1) : amount).split('.');
  const v = Number(whole || '0') * 100 + Number(frac.padEnd(2, '0').slice(0, 2));
  return negative ? -v : v;
}

export function fromCents(c: number): string {
  const n = Math.abs(c);
  return `${c < 0 ? '-' : ''}${Math.floor(n / 100)}.${String(n % 100).padStart(2, '0')}`;
}
