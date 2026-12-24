import { test, expect, login, ADMIN, ORGANIZER } from './helpers';

test('only admins can open user management', async ({ page }) => {
  await login(page, ...ORGANIZER);
  await page.waitForURL(/\/app\//);
  await page.goto('/app/admin/users');
  await expect(page).not.toHaveURL(/admin\/users/);
});

test('admin can disable and re-enable a user, and a disabled user cannot sign in', async ({ page, browser }) => {
  await login(page, ...ADMIN);
  await page.waitForURL(/\/app\//);
  await page.goto('/app/admin/users');
  const row = page.locator('table tbody tr', { hasText: 'attendee@dodem.test' });
  await expect(row).toBeVisible();

  await row.getByRole('switch').click();
  await page.locator('button.y').click();   // confirm dialog
  await expect(row.getByText('Disabled')).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await login(other, 'attendee@dodem.test', 'Attendee@1234');
  await expect(other).toHaveURL(/\/login/);

  await row.getByRole('switch').click();
  await page.locator('button.y').click();
  await expect(row.getByText('Active')).toBeVisible();
  const again = await (await browser.newContext()).newPage();
  await login(again, 'attendee@dodem.test', 'Attendee@1234');
  await expect(again).toHaveURL(/\/account/);
});

test('admin cannot lock themselves out by disabling their own account', async ({ page }) => {
  await login(page, ...ADMIN);
  await page.waitForURL(/\/app\//);
  await page.goto('/app/admin/users');
  const me = page.locator('table tbody tr', { hasText: '(you)' });
  await me.getByRole('switch').click();
  await page.locator('button.y').click();
  await expect(me.getByText('Active')).toBeVisible();   // the server refuses; the account stays active
});
