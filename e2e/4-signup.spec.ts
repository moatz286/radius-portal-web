import { expect, test, type Page } from '@playwright/test';
import { signIn } from './helpers';
import { state } from './state';

async function fill(page: Page, f: { company: string; email: string; slug: string }) {
  await page.goto('/en/platform/register');
  await page.waitForLoadState('networkidle');
  const inputs = page.locator('form input:not([tabindex="-1"])');
  await inputs.nth(0).fill(f.company);
  await inputs.nth(1).fill('Test Person');
  await inputs.nth(2).fill(f.email);
  await inputs.nth(3).fill('0912345678');
  await page.locator('form select').selectOption({ index: 1 });
  await inputs.nth(4).fill(f.slug);
  await inputs.nth(5).fill('SignupPass-12345');
  await inputs.nth(6).fill('SignupPass-12345');
  await page.locator('form button[type=submit]').click();
}

// The API allows five sign-ups a minute per address, so this file makes four.
test.describe('provider sign-up', () => {
  test('says what is wrong: email in use, address taken, address reserved', async ({ page }) => {
    const { alpha } = state();
    await fill(page, { company: 'Gamma', email: alpha.email, slug: `gamma-${Date.now().toString(36)}` });
    await expect(page.locator('main')).toContainText('An account with this email already exists');
    await fill(page, { company: 'Gamma', email: `g-${Date.now()}@e2e.local`, slug: alpha.slug });
    await expect(page.locator('main')).toContainText('This address is already taken');
    await fill(page, { company: 'Gamma', email: `g2-${Date.now()}@e2e.local`, slug: 'admin' });
    await expect(page.locator('main')).toContainText('This address is reserved');
  });

  test('creates the account at once, and the new provider signs in without picking one', async ({ page }) => {
    test.setTimeout(120_000);
    await page.waitForTimeout(61_000); // the API's sign-up limit: five a minute
    const email = `signup-${Date.now()}@e2e.local`;
    await fill(page, { company: 'Delta Net', email, slug: `delta-${Date.now().toString(36)}` });
    await expect(page.locator('main')).toContainText('Your account is ready');
    await signIn(page, email, 'SignupPass-12345');
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('select')).toHaveCount(0);
  });
});
