import { expect, test } from '@playwright/test';

test('the sign-in page opens', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Staff sign in' })).toBeVisible();
});

test('a signed-out visitor is sent to sign in instead of an unknown desk page', async ({ page }) => {
  await page.goto('/this-page-is-not-on-the-desk');
  await expect(page).toHaveURL(/\/login/);
});

test('the offline banner appears when the desk loses the network', async ({ page, context }) => {
  await page.goto('/login');
  await context.setOffline(true);
  await expect(page.getByRole('status')).toContainText('offline');
  await context.setOffline(false);
  await expect(page.getByText('You appear to be offline')).toHaveCount(0);
});
