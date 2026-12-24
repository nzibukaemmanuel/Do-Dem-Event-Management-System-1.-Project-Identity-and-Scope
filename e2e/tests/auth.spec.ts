import { test, expect, login, ORGANIZER, ATTENDEE, STAFF } from './helpers';

test('organizer signs in and sees the dashboard with real stats', async ({ page }) => {
  await login(page, ...ORGANIZER);
  await expect(page).toHaveURL(/\/app\/dashboard/);
  await expect(page.getByText('Upcoming Events')).toBeVisible();
  await expect(page.getByText('Total Bookings')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Check-in' })).toBeVisible();
});

test('wrong password is rejected', async ({ page }) => {
  await login(page, ORGANIZER[0], 'nope-nope-1');
  await expect(page).toHaveURL(/\/login/);
});

test('anonymous users are redirected away from the back office', async ({ page }) => {
  await page.goto('/app/dashboard');
  await expect(page).toHaveURL(/\/login/);
});

test('attendee cannot open organizer pages', async ({ page }) => {
  await login(page, ...ATTENDEE);
  await page.waitForURL(/\/account/);
  await page.goto('/app/dashboard');
  await expect(page).not.toHaveURL(/\/app\/dashboard/);
});

test('staff only get the check-in workspace', async ({ page }) => {
  await login(page, ...STAFF);
  await page.waitForURL(/\/app\//);
  await page.goto('/app/financials');
  await expect(page).not.toHaveURL(/\/app\/financials/);
});
