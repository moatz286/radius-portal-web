import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderScreen, ADMIN } from '@/test/admin';
import { stubApi } from '@/test/render';
import { ADMIN_NAV, Shell } from './shell';

const nav = (permissions: string[] | null) => {
  stubApi();
  renderScreen(<Shell nav={ADMIN_NAV} namespace="Admin.nav"><p>page</p></Shell>, { user: { ...ADMIN, permissions } });
  return screen.queryAllByRole('link').map((l) => l.getAttribute('href'));
};

describe('menu for a staff role', () => {
  it('shows everything to an administrator without a role', () => {
    const links = nav(null);
    for (const href of ['/payments', '/reports', '/nas', '/subscribers', '/settings']) expect(links).toContain(href);
  });
  it('hides what the role does not allow, and keeps what every administrator reaches', () => {
    const links = nav(['reports.view']);
    expect(links).toContain('/reports');
    expect(links).not.toContain('/payments');
    expect(links).not.toContain('/nas');
    expect(links).toContain('/subscribers');
    expect(links).toContain('/plans');
  });
});
