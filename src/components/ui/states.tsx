'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { adminErrorKey, errorDetail } from '@/components/admin/errors';
import { Button, Card } from './ui';

/** Grey shapes while a list loads. The words are for screen readers only. */
export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  const t = useTranslations('Admin.state');
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-3">
      <span className="sr-only">{t('loading')}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
      ))}
    </div>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center gap-2 py-10 text-center">
      <p className="text-base font-semibold">{title}</p>
      {hint && <p className="max-w-sm text-sm text-zinc-600 dark:text-zinc-400">{hint}</p>}
      {action}
    </Card>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useTranslations('Admin');
  const detail = errorDetail(error);
  return (
    <Card role="alert" className="flex flex-col items-start gap-2 border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950">
      <p className="font-semibold text-red-900 dark:text-red-100">{t(`errors.${adminErrorKey(error)}` as 'errors.generic')}</p>
      {detail && (
        <p dir="ltr" className="text-xs text-red-900/80 dark:text-red-100/80">
          {detail}
        </p>
      )}
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          {t('state.retry')}
        </Button>
      )}
    </Card>
  );
}

/** A mutation's failure shown inline, near the button that caused it. */
export function InlineError({ error }: { error: unknown }) {
  const t = useTranslations('Admin');
  if (!error) return null;
  const detail = errorDetail(error);
  return (
    <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">
      {t(`errors.${adminErrorKey(error)}` as 'errors.generic')}
      {detail && (
        <span dir="ltr" className="mt-0.5 block text-xs font-normal">
          {detail}
        </span>
      )}
    </p>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
