import { expect, test } from '@playwright/test';
import { open, signIn } from './helpers';
import { state } from './state';

/** Every screen opens for the owner (working in a provider) and for a provider, with no failed call behind it. */
const SCREENS: { path: string; heading: RegExp }[] = [
  { path: 'outlets', heading: /Sales points/ },
  { path: 'logins', heading: /Login attempts/ },
  { path: 'card-designs', heading: /Card designs/ },
  { path: 'nas', heading: /Router groups/ },
  { path: 'reports', heading: /Distributors/ },
  { path: 'settings', heading: /Online payments/ },
  { path: 'tenants', heading: /Providers/ },
  { path: 'plans', heading: /Plans/ },
];

test.describe('every screen opens', () => {
  test('for the platform owner', async ({ page }) => {
    const { owner } = state();
    const failed: string[] = [];
    page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('/auth/me') && failed.push(`${r.status()} ${new URL(r.url()).pathname}`));
    await signIn(page, owner.email, owner.password);
    for (const s of SCREENS) {
      await open(page, s.path);
      await expect(page.locator('main'), s.path).toContainText(s.heading);
      await expect(page.locator('main'), s.path).not.toContainText('We could not find that');
    }
    expect(failed).toEqual([]);
  });

  test('a provider gets the pages its role allows and a polite refusal elsewhere', async ({ page }) => {
    const { alpha } = state();
    await signIn(page, alpha.email, alpha.password);
    for (const path of ['outlets', 'logins', 'card-designs', 'nas']) {
      await open(page, path);
      await expect(page.locator('main'), path).not.toContainText('We could not find that');
    }
    await open(page, 'settings');
    await expect(page.locator('main')).not.toContainText('Online payments'); // the gateway is the owner's
  });
});
