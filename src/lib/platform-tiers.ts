/**
 * The packages shown on the platform page. `giftSubscribers` and `giftCards` are free extras on top of the package
 * (10% on the smaller ones, 5% on the large ones), shown as a gift. Prices are monthly, in SDG.
 */
export interface PlatformTier {
  code: string;
  subscribers: number;
  servers: number;
  cards: number;
  price: number;
  giftSubscribers: number;
  giftCards: number;
}

export const PLATFORM_TIERS: PlatformTier[] = [
  { code: 'P100', subscribers: 100, servers: 1, cards: 5000, price: 50000, giftSubscribers: 10, giftCards: 500 },
  { code: 'P150', subscribers: 150, servers: 2, cards: 6000, price: 80000, giftSubscribers: 15, giftCards: 600 },
  { code: 'P200', subscribers: 200, servers: 3, cards: 12000, price: 110000, giftSubscribers: 20, giftCards: 1200 },
  { code: 'P250', subscribers: 250, servers: 5, cards: 15000, price: 140000, giftSubscribers: 25, giftCards: 1500 },
  { code: 'P350', subscribers: 350, servers: 6, cards: 16000, price: 175000, giftSubscribers: 35, giftCards: 1600 },
  { code: 'P400', subscribers: 400, servers: 7, cards: 21000, price: 200000, giftSubscribers: 40, giftCards: 2100 },
  { code: 'P450', subscribers: 450, servers: 10, cards: 30000, price: 270000, giftSubscribers: 45, giftCards: 3000 },
  { code: 'BUSINESS', subscribers: 2000, servers: 20, cards: 80000, price: 475000, giftSubscribers: 100, giftCards: 4000 },
  { code: 'BUSINESS_PLUS', subscribers: 3000, servers: 25, cards: 80000, price: 680000, giftSubscribers: 150, giftCards: 4000 },
  { code: 'DISTRIBUTORS', subscribers: 3500, servers: 30, cards: 100000, price: 1300000, giftSubscribers: 175, giftCards: 5000 },
  { code: 'VIB', subscribers: 5000, servers: 100, cards: 130000, price: 3500000, giftSubscribers: 250, giftCards: 6500 },
];
