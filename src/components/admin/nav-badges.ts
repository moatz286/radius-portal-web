'use client';

import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { listProviderPayments } from '@/lib/admin-api';
import type { AuthUser, ProviderPayment } from '@/lib/admin-types';

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

const seenKey = (userId: string) => `rb_seen_payments:${userId}`;
const readSeen = (userId: string): number => {
  try {
    return Number(window.localStorage.getItem(seenKey(userId))) || 0;
  } catch {
    return 0;
  }
};

/** Decisions on a provider's own payments (accepted or refused) it has not yet acknowledged. */
export function useUnseenDecisions(user: AuthUser): { items: ProviderPayment[]; acknowledge: () => void } {
  const q = useQuery({
    queryKey: ['nav-badge', 'decided', user.id],
    queryFn: () => listProviderPayments(),
    enabled: user.role === 'TENANT_ADMIN',
    refetchInterval: 60_000,
  });
  const seen = useSyncExternalStore(subscribe, () => readSeen(user.id), () => 0);
  const items = (q.data ?? []).filter((p) => p.status !== 'PENDING' && p.decidedAt && Date.parse(p.decidedAt) > seen);
  return {
    items,
    acknowledge: () => {
      const newest = Math.max(0, ...items.map((p) => Date.parse(p.decidedAt!)));
      try {
        window.localStorage.setItem(seenKey(user.id), String(newest));
      } catch {
        /* a browser that refuses storage just shows them again */
      }
      listeners.forEach((fn) => fn()); // every menu and page showing the counter reads it again
    },
  };
}

/** Counters for the menu: payments waiting for the owner; decisions a provider has not seen yet. */
export function useNavBadges(user: AuthUser): Record<string, number> {
  const waiting = useQuery({
    queryKey: ['nav-badge', 'waiting', user.id],
    queryFn: () => listProviderPayments('PENDING'),
    enabled: user.role === 'SUPER_ADMIN',
    refetchInterval: 60_000,
  });
  const decided = useUnseenDecisions(user);
  return {
    ...(user.role === 'SUPER_ADMIN' ? { payments: waiting.data?.length ?? 0 } : {}),
    ...(user.role === 'TENANT_ADMIN' ? { billing: decided.items.length } : {}),
  };
}
