import { expect, test } from '@playwright/test';
import { open, signIn } from './helpers';
import { state } from './state';

test.describe('two owners', () => {
  test('each sees only the providers they created, on the page and through the API', async ({ page, browser }) => {
    const { owner, owner2, alpha, beta } = state();
    await signIn(page, owner2.email, owner2.password);
    await open(page, 'system');
    await expect(page.locator('main')).toContainText(beta.name);
    await expect(page.locator('main')).not.toContainText(alpha.name);

    const first = await browser.newPage();
    await signIn(first, owner.email, owner.password);
    await open(first, 'system');
    const status = await first.evaluate(async (id) => (await fetch(`/api/v1/billing/payments?tenantId=${id}`)).status, beta.id);
    expect(status).toBe(403);
    expect(await first.evaluate(async (id) => (await fetch(`/api/v1/tenants/${id}`)).status, beta.id)).toBe(404);
  });
});
