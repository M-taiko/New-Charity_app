import { expect, test } from '@playwright/test';

// Per-role smoke flows (plan 24.1): agent, researcher, supervisor (read-only).

async function login(page: import('@playwright/test').Page, email: string) {
  await page.goto('/app/login', { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', '123456789');
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 20000 });
  await expect(page.locator('.z-nav-root-link').first()).toBeVisible({ timeout: 15000 });
}

/**
 * A page's name is on screen in the sidebar once its place is unfolded. The
 * Zad UI pattern's accordion keeps only the page's own module and section
 * open, so the module (and the section) the page hangs under is opened for it;
 * a page kept in Quick access is under that heading instead.
 */
async function expectPageInMenu(page: import('@playwright/test').Page, name: string) {
  const sidebar = page.locator('.z-nav-column .z-nav-vertical');
  const link = sidebar
    .locator('.z-nav-accordion a.z-nav-link')
    .filter({ has: page.locator('.z-nav-label', { hasText: new RegExp(`^${name}$`) }) });
  const unfold = (head: HTMLElement): void => {
    if (head.getAttribute('aria-expanded') === 'false') {
      head.click();
    }
  };
  if ((await link.count()) === 0) {
    await sidebar.locator('.z-nav-quick-header').evaluate(unfold);
  } else {
    await link.first().evaluate((el: HTMLElement) => {
      unfold(el.closest('.z-nav-module')?.querySelector<HTMLElement>(':scope > .z-nav-header') as HTMLElement);
      const toggle = el.closest('.z-nav-section')?.querySelector<HTMLElement>(':scope > .z-nav-heading-toggle');
      if (toggle) {
        unfold(toggle);
      }
    });
  }
  await expect(sidebar.getByText(name, { exact: true }).first()).toBeVisible({ timeout: 5000 });
}

test('agent sees my-custodies and my-expenses, not management', async ({ page }) => {
  await login(page, 'agent-t@t.local');
  await expectPageInMenu(page, 'عهداتي');
  await expectPageInMenu(page, 'مصروفاتي');
  const sidebar = page.locator('.z-nav-column');
  await expect(sidebar.getByText('الخزائن')).toHaveCount(0);
});

test('researcher sees cases and my cases', async ({ page }) => {
  await login(page, 'researcher-t@t.local');
  await expect(page.getByText('الحالات الاجتماعية').first()).toBeVisible();
  await expectPageInMenu(page, 'حالاتي');
});

test('supervisor is read-only: no action buttons anywhere', async ({ page }) => {
  await login(page, 'supervisor-t@t.local');
  // tracking page is visible to supervisor
  await expectPageInMenu(page, 'متابعة العهدات');
  await page.goto('/app/custodies/tracking');
  await expect(page.locator('.ledger-table, .stat-tile').first()).toBeVisible({ timeout: 15000 });
  // no create/add/approve buttons on supervisor pages
  for (const label of ['إنشاء', 'إضافة', 'الموافقة', 'حفظ']) {
    const count = await page.getByRole('button', { name: label }).count();
    expect(count, `button "${label}" must not appear for supervisor`).toBe(0);
  }
});
