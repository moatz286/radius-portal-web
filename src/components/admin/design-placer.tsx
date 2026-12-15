'use client';

import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import type { DesignConfig } from '@/lib/admin-types';
import { Button } from '@/components/ui/ui';

export type Part = 'title' | 'code' | 'info' | 'qr';
type Positions = DesignConfig['positions'];

/** Where each part sits before the designer moves it: roughly where the centred stack puts it. */
const START: Record<Part, { x: number; y: number }> = { title: { x: 50, y: 18 }, code: { x: 50, y: 50 }, info: { x: 50, y: 74 }, qr: { x: 86, y: 76 } };
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v * 10) / 10));

/**
 * A picture of one card (its colours and background picture) where the title, code, details and QR code can be dragged to where they
 * should print. A part that is never moved stays in the centred stack. The positions are percentages of the card, so they hold at any size.
 */
export function DesignPlacer({ c, onChange }: { c: DesignConfig; onChange: (positions: Positions) => void }) {
  const t = useTranslations('Admin.cardDesigns.place');
  const box = useRef<HTMLDivElement>(null);
  const positions = c.positions ?? {};
  const parts: Part[] = ['title', 'code', ...(c.fields.length ? (['info'] as const) : []), ...(c.showQr ? (['qr'] as const) : [])];
  const at = (k: Part) => positions[k] ?? START[k];
  const move = (k: Part, x: number, y: number) => onChange({ ...positions, [k]: { x: clamp(x), y: clamp(y) } });
  const label = (k: Part) => (k === 'title' ? c.title || t('title') : k === 'code' ? '4829165037' : k === 'info' ? t('info') : 'QR');
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">{t('heading')}</p>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">{t('hint')}</p>
      <div
        ref={box}
        data-testid="placer"
        className="relative w-full max-w-md touch-none select-none overflow-hidden"
        style={{
          aspectRatio: `${c.cardWidthMm} / ${c.cardHeightMm}`,
          backgroundColor: c.backgroundColor,
          backgroundImage: c.backgroundImage ? `url("${c.backgroundImage}")` : undefined,
          backgroundSize: '100% 100%',
          color: c.textColor,
          border: `1px solid ${c.accentColor}`,
          borderRadius: 6,
        }}
      >
        {parts.map((k) => (
          <button
            key={k}
            type="button"
            aria-label={t('move', { part: k === 'title' ? t('title') : k === 'code' ? t('code') : k === 'info' ? t('info') : 'QR' })}
            className="absolute cursor-grab rounded border border-dashed border-sky-600 bg-white/60 px-1 text-xs font-bold text-black focus:outline-none focus:ring-2 focus:ring-sky-600 active:cursor-grabbing"
            style={{ left: `${at(k).x}%`, top: `${at(k).y}%`, transform: 'translate(-50%, -50%)', fontFamily: k === 'code' ? 'ui-monospace, monospace' : undefined, color: k === 'title' ? c.accentColor : undefined }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!(e.buttons & 1) || !box.current) return;
              const r = box.current.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) return;
              move(k, ((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
            }}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 10 : 2;
              const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
              if (!d) return;
              e.preventDefault();
              move(k, at(k).x + d[0]!, at(k).y + d[1]!);
            }}
          >
            {label(k)}
          </button>
        ))}
      </div>
      {Object.keys(positions).length > 0 && (
        <div>
          <Button variant="secondary" onClick={() => onChange({})}>{t('reset')}</Button>
        </div>
      )}
    </div>
  );
}
