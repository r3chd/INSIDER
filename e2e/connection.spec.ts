import { expect, test } from '@playwright/test';

test('page connects to the server', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('Connected');
});

test('page still loads when the connection fails', async ({ page }) => {
  await page.route('**/socket.io/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Party game' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Connecting...');
});
