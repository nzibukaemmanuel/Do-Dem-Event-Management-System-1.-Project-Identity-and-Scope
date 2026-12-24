import { test, expect, login, ORGANIZER } from './helpers';

test.describe('inbox', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, ...ORGANIZER);
    await page.waitForURL(/\/app\//);
    await page.goto('/app/inbox');
  });

  test('opens a message and toggles its read state', async ({ page }) => {
    const first = page.locator('button.item').first();
    await expect(first).toBeVisible();
    await first.click();
    await expect(page.getByRole('button', { name: /Mark as (read|unread)/ })).toBeVisible();
    const before = await page.getByRole('button', { name: /Mark as (read|unread)/ }).textContent();
    await page.getByRole('button', { name: /Mark as (read|unread)/ }).click();
    await expect(page.getByRole('button', { name: /Mark as (read|unread)/ })).not.toHaveText(before!.trim());
  });

  test('payments tab lists gateway payments', async ({ page }) => {
    await page.getByRole('tab', { name: /payments/i }).click();
    await expect(page.locator('table tbody tr, .mcard').first()).toBeVisible();
  });

  test('message search filters the list', async ({ page }) => {
    const search = page.locator('dd-search-input input');
    await search.fill('zzzz-nothing-matches');
    await search.press('Enter');
    await expect(page.getByText('No messages')).toBeVisible();
  });
});
