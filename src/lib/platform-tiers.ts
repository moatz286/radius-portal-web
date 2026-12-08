/**
 * The packages shown on the platform page, by how many subscribers a provider serves. A null price shows
 * "Contact us"; set a monthly price in SDG here once it is decided.
 */
export interface PlatformTier {
  code: string;
  subscribers: number | null;
  /** Monthly price in SDG, or null to ask visitors to get in touch. */
  price: number | null;
}

export const PLATFORM_TIERS: PlatformTier[] = [
  { code: 'T100', subscribers: 100, price: null },
  { code: 'T250', subscribers: 250, price: null },
  { code: 'T500', subscribers: 500, price: null },
  { code: 'T1000', subscribers: 1000, price: null },
  { code: 'T3000', subscribers: 3000, price: null },
  { code: 'CUSTOM', subscribers: null, price: null },
];
