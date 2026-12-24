import AxeBuilder from '@axe-core/playwright';
import { test, expect, login, ORGANIZER, ATTENDEE } from './helpers';

const scan = async (page: any, url: string) => {
  await page.goto(url);
  // the notification stream keeps one request open, so network-idle is never reached: wait for spinners instead
  await page.waitForLoadState('load');
  await expect(page.locator('dd-loading')).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(500);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.map((v: any) => `${v.id}: ${v.nodes[0].target.join(' ')}`), url).toEqual([]);
};

test('public pages have no WCAG A/AA violations', async ({ page }) => {
  for (const u of ['/', '/login', '/register', '/events/1']) await scan(page, u);
});

test('organizer pages have no WCAG A/AA violations', async ({ page }) => {
  await login(page, ...ORGANIZER);
  await page.waitForURL(/\/app\//);
  for (const u of ['/app/dashboard', '/app/events', '/app/events/new', '/app/calendar', '/app/bookings', '/app/invoices',
    '/app/inbox', '/app/financials', '/app/gallery', '/app/feedback', '/app/check-in', '/app/settings']) await scan(page, u);
});

test('attendee pages have no WCAG A/AA violations', async ({ page }) => {
  await login(page, ...ATTENDEE);
  await page.waitForURL(/\/account/);
  for (const u of ['/account', '/account/bookings', '/account/payments']) await scan(page, u);
});

test('login form is fully keyboard operable', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel(/email/i).focus();
  await page.keyboard.type(ORGANIZER[0]);
  await page.keyboard.press('Tab');
  await page.keyboard.type(ORGANIZER[1]);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/app\/dashboard/);
});
