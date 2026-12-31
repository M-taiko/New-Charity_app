import { expect, test } from '@playwright/test';

// The money tiles above a list follow its search and filters. Their count-up once wrote
// into the element itself, and the first figure then stayed whatever was filtered.
test('the totals above the expenses follow the search', async ({ page }) => {
  await page.goto('/app/login', { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', 'donia.a5ra2019@gmail.com');
  await page.fill('input[type="password"]', '123456789');
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 20000 });

  await page.goto('/app/expenses');
  const total = page.locator('.stat-tile__number').first();
  await expect(total).toBeVisible({ timeout: 15000 });
  await page.locator('.ledger-table__filter').first().fill('zzzz-no-such-expense');
  await expect(total).toHaveText('0.00', { timeout: 10000 });
  await page.locator('.ledger-table__filter').first().fill('');
  await expect(total).not.toHaveText('0.00', { timeout: 10000 });
});
