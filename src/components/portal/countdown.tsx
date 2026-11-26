'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { formatCountdown } from '@/lib/format';

const subscribe = (notify: () => void) => {
  const id = setInterval(notify, 1000);
  return () => clearInterval(id);
};

/** Time left until `until`, ticking each second. Calls `onDone` once when it reaches zero. */
export function Countdown({ until, onDone }: { until: string; onDone?: () => void }) {
  const now = useSyncExternalStore(subscribe, () => Math.floor(Date.now() / 1000) * 1000, () => 0);
  const left = Date.parse(until) - now;
  const done = now > 0 && left <= 0;
  useEffect(() => {
    if (done) onDone?.();
  }, [done, onDone]);
  return (
    <span dir="ltr" className="font-mono tabular-nums">
      {now === 0 ? '–:––' : formatCountdown(left)}
    </span>
  );
}
