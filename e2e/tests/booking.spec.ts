import { test, expect } from './helpers';

test('guest books tickets, pays through the sandbox gateway and receives a confirmed booking', async ({ page }) => {
  await page.goto('/');
  await page.locator('a[href^="/events/"]').first().click();
  await expect(page).toHaveURL(/\/events\/\d+/);

  // choose one ticket of the first purchasable type
  await page.getByRole('button', { name: 'Increase quantity' }).first().click();
  await page.getByRole('button', { name: 'Book tickets' }).click();
  await expect(page).toHaveURL(/\/checkout\//);

  await page.fill('#cn', 'E2E Buyer');
  await page.fill('#ce', `e2e+${Date.now()}@example.com`);
  await page.fill('#cp', '+233240000000');
  await page.fill('#an0', 'E2E Buyer');
  await page.getByRole('button', { name: /Continue to payment|Confirm free booking/ }).click();

  await page.getByRole('button', { name: /^Pay / }).click();
  await page.getByRole('button', { name: 'Approve payment' }).click();
  await expect(page.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible({ timeout: 30_000 });
});
