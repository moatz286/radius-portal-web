'use client';

import { useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { readHotspotContext } from '@/lib/hotspot';
import type { HotspotContext } from '@/lib/portal-types';

/** Where the customer connected from, as the hotspot's redirect told us (see lib/hotspot). Needs a Suspense boundary above. */
export function useHotspot(): HotspotContext {
  const params = useSearchParams();
  return useMemo(() => readHotspotContext(params), [params]);
}
