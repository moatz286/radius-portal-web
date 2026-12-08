import { expect, test } from '@playwright/test';
import { open, receiptImage, sendReceipt, signIn } from './helpers';
import { state } from './state';

test.describe('the platform owner', () => {
  test('sees the platform page with their providers only, and their own pay-into account filled in', async ({ page }) => {
    const { owner, alpha, beta } = state();
    await signIn(page, owner.email, owner.password);
    await expect(page.locator('nav')).toContainText('Payments');
    await expect(page.locator('nav')).toContainText('Platform');
    await open(page, 'system');
    const main = page.locator('main');
    await expect(main).toContainText(alpha.name);
    await expect(main).not.toContainText(beta.name);
    await expect(main).not.toContainText('We could not find that');
    await expect(main.locator('input').first()).toBeVisible();
    const values = await main.locator('input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
    expect(values).toContain('1234567890');
  });

  test('looks at a provider\'s receipt and accepts it, and the provider then sees it accepted', async ({ page, browser }) => {
    const { owner, alpha } = state();
    await signIn(page, owner.email, owner.password);
    await open(page, 'payments');
    await expect(page.locator('main')).toContainText(alpha.name);
    await page.getByRole('button', { name: 'View receipt' }).first().click();
    await expect(page.getByRole('dialog').locator('img')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Accept' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: /accept|confirm/i }).last().click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.locator('main')).not.toContainText(alpha.name);

    const provider = await browser.newPage();
    await signIn(provider, alpha.email, alpha.password);
    await open(provider, 'billing');
    await expect(provider.locator('main')).toContainText('Accepted');
  });

  test('the customers\' receipts tab opens for a chosen provider', async ({ page }) => {
    const { owner } = state();
    await signIn(page, owner.email, owner.password);
    await open(page, 'payments');
    await page.getByText(/Customers. receipts/).first().click();
    await expect(page.locator('main')).toContainText('Customers\' Bankak receipts');
  });

  test('refuses a second owner\'s provider payment with a reason the provider can read', async ({ page, browser }) => {
    const { owner2, beta } = state();
    const provider = await browser.newPage();
    await signIn(provider, beta.email, beta.password);
    await sendReceipt(provider, await receiptImage(browser, ['Transfer', '475,000 SDG']), `TX-${Date.now()}`);

    await signIn(page, owner2.email, owner2.password);
    await open(page, 'payments');
    await expect(page.locator('main')).toContainText(beta.name);
    await page.getByRole('button', { name: 'Refuse' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('textarea, input:not([type=file])').first().fill('Amount does not match');
    await dialog.getByRole('button', { name: /refuse|confirm/i }).last().click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('main')).not.toContainText(beta.name);

    await open(provider, 'billing');
    await expect(provider.locator('main')).toContainText('Refused');
    await expect(provider.locator('main')).toContainText('Amount does not match');
    await expect(provider.locator('main')).toContainText(/was refused: Amount does not match/); // the notice
    await expect(provider.getByLabel('1 item needs you')).toBeVisible(); // the menu counter
    await provider.getByRole('button', { name: 'Got it' }).click();
    await expect(provider.getByLabel('1 item needs you')).toBeHidden();
  });
});
