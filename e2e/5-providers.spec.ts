import { expect, test } from '@playwright/test';
import { open, signIn } from './helpers';
import { state } from './state';

async function makeProvider(slug: string) {
  const { api, owner } = state();
  const res = await fetch(`${api}/tenants`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${owner.token}` },
    body: JSON.stringify({ slug, name: `Temp ${slug}`, admin: { email: `admin@${slug}.e2e.local`, password: 'ProviderPass-12345' } }),
  });
  expect(res.status).toBe(201);
  return { name: `Temp ${slug}`, slug };
}

test.describe('the owner\'s Providers page', () => {
  test('deletes a provider that was never used', async ({ page }) => {
    const { owner } = state();
    const p = await makeProvider(`del-${Date.now().toString(36)}`);
    await signIn(page, owner.email, owner.password);
    await open(page, 'tenants');
    const row = page.locator('li', { hasText: p.name });
    await row.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete provider' }).click();
    await expect(page.locator('main')).not.toContainText(p.name);
  });

  test('moves a provider to the other owner, who then sees it while the first no longer does', async ({ page, browser }) => {
    const { owner, owner2 } = state();
    const p = await makeProvider(`mv-${Date.now().toString(36)}`);
    await signIn(page, owner.email, owner.password);
    await open(page, 'tenants');
    await page.locator('li', { hasText: p.name }).getByRole('button', { name: 'Move to another owner' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('New owner').selectOption({ label: owner2.email });
    await dialog.getByRole('button', { name: 'Move' }).click();
    await expect(page.locator('main')).not.toContainText(p.name);

    const second = await browser.newPage();
    await signIn(second, owner2.email, owner2.password);
    await open(second, 'tenants');
    await expect(second.locator('main')).toContainText(p.name);
  });
});
