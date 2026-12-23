/**
 * A package the platform sells to providers (GET /platform/tiers). `giftSubscribers` and `giftCards` are free extras on top,
 * shown as a gift. The price is monthly, in SDG. The platform owner edits them on the Packages page.
 */
export interface PlatformTier {
  code: string;
  nameAr: string;
  nameEn: string;
  subscribers: number;
  servers: number;
  cards: number;
  price: string;
  giftSubscribers: number;
  giftCards: number;
  isActive: boolean;
}

export const tierName = (t: PlatformTier, locale: string) => (locale === 'ar' ? t.nameAr : t.nameEn);
