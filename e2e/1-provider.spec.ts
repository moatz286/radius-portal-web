import { expect, test } from '@playwright/test';
import { open, receiptImage, sendReceipt, signIn } from './helpers';
import { state } from './state';

test.describe('a provider', () => {
  test('lands on its own dashboard, sees only its own menu, and is kept out of the owner pages', async ({ page }) => {
    const { alpha } = state();
    await signIn(page, alpha.email, alpha.password);
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('select')).toHaveCount(0); // no provider to pick
    await expect(page.locator('nav')).toContainText('Billing');
    await expect(page.locator('nav')).not.toContainText('Payments');
    await expect(page.locator('nav')).not.toContainText('Platform');
    for (const path of ['system', 'payments']) {
      await open(page, path);
      await expect(page.locator('main')).toContainText('platform operators only');
    }
  });

  test('settings show only the provider\'s own cards', async ({ page }) => {
    const { alpha } = state();
    await signIn(page, alpha.email, alpha.password);
    await open(page, 'settings');
    await expect(page.locator('main')).toContainText('Subscriber policies');
    await expect(page.locator('main')).toContainText('Change my password');
    await expect(page.locator('main')).not.toContainText('Customer reminders');
    await expect(page.locator('main')).not.toContainText('Customer groups');
  });

  test('pays into the owner\'s account and sends a receipt that then waits for review', async ({ page, browser }) => {
    const { alpha } = state();
    await signIn(page, alpha.email, alpha.password);
    await open(page, 'billing');
    const main = page.locator('main');
    await expect(main).toContainText('Pay into this account');
    await expect(main).toContainText('Bank of Khartoum');
    await expect(main).toContainText('1234567890');
    await expect(main).toContainText('Unpaid');
    await sendReceipt(page, await receiptImage(browser, ['Transfer receipt', 'Radius Platform Ltd', '475,000 SDG']), `TX-${Date.now()}`);
    await expect(main).toContainText('Your payments');
  });

  test('signs out to the login page and stays there', async ({ page }) => {
    const { alpha } = state();
    await signIn(page, alpha.email, alpha.password);
    let navigations = 0;
    page.on('framenavigated', (f) => f === page.mainFrame() && navigations++);
    await page.getByRole('button', { name: /sign out/i }).click();
    await page.waitForURL(/\/login/);
    await page.waitForTimeout(3000);
    expect(page.url()).toContain('/login');
    expect(navigations).toBeLessThanOrEqual(2);
  });

  test('reads right to left in Arabic', async ({ page }) => {
    const { alpha } = state();
    await signIn(page, alpha.email, alpha.password, 'ar');
    await open(page, 'billing', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('main')).toContainText('حوّل إلى هذا الحساب');
  });
});
