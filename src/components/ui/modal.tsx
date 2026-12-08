'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './ui';

let locks = 0;
/** Freezes the page behind a dialog (counted, so a dialog opened over another keeps it frozen until both close). */
function lockPageScroll() {
  if (locks++ === 0) document.body.style.overflow = 'hidden';
  return () => {
    if (--locks === 0) document.body.style.overflow = '';
  };
}

/** A dialog over the page: Escape closes it, focus moves into it and returns to what opened it. */
export function Modal({ title, onClose, children, closeLabel }: { title: string; onClose: () => void; children: ReactNode; closeLabel: string }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(lockPageScroll, []);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl bg-white p-5 shadow-xl focus:outline-none sm:rounded-2xl dark:bg-zinc-900"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id={id} className="text-lg font-semibold">
            {title}
          </h2>
          <Button variant="ghost" aria-label={closeLabel} onClick={onClose} className="-m-2 min-h-10 px-3">
            ✕
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
