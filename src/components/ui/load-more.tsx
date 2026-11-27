'use client';

import { useTranslations } from 'next-intl';
import { Button } from './ui';

export function LoadMore({ hasNext, loading, onClick }: { hasNext: boolean; loading: boolean; onClick: () => void }) {
  const t = useTranslations('Admin.state');
  if (!hasNext) return null;
  return (
    <Button variant="secondary" onClick={onClick} disabled={loading} className="self-center">
      {loading ? t('loading') : t('loadMore')}
    </Button>
  );
}
