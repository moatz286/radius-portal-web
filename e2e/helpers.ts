import { expect, type Browser, type Page } from '@playwright/test';

export async function signIn(page: Page, email: string, password: string, locale = 'en') {
  await page.goto(`/${locale}/login`);
  await page.waitForLoadState('networkidle');
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 30_000 });
}

export async function open(page: Page, path: string, locale = 'en') {
  await page.goto(`/${locale}/${path}`);
  await page.waitForLoadState('networkidle');
}

/** A picture of a bank transfer, made by rendering a page: a real PNG the API accepts as a receipt. */
export async function receiptImage(browser: Browser, lines: string[]): Promise<Buffer> {
  const page = await browser.newPage({ viewport: { width: 700, height: 500 } });
  await page.setContent(`<body style="margin:0;background:#fff;font:28px sans-serif;padding:40px">${lines.join('<br>')}</body>`);
  const png = await page.screenshot();
  await page.close();
  return png;
}

export async function sendReceipt(page: Page, png: Buffer, reference: string) {
  await open(page, 'billing');
  await page.getByRole('button', { name: /I paid/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type=file]').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: png });
  await dialog.locator('input:not([type=file])').first().fill(reference);
  await dialog.getByRole('button', { name: /send/i }).last().click();
  await expect(page.locator('main')).toContainText('Waiting for review');
}
