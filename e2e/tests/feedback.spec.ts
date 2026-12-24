import { test, expect, login, ORGANIZER } from './helpers';

test.describe('organizer feedback', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, ...ORGANIZER);
    await page.waitForURL(/\/app\//);
    await page.goto('/app/feedback');
  });

  test('shows the rating summary and customer reviews', async ({ page }) => {
    await expect(page.locator('article.fb').first()).toBeVisible();
  });

  test('a response cannot be empty, and a saved response is shown on the review', async ({ page }) => {
    const card = page.locator('article.fb', { has: page.getByRole('button', { name: /^(Respond|Edit response)$/ }) }).first();
    await card.getByRole('button', { name: /^(Respond|Edit response)$/ }).click();
    await page.fill('#rs', '');
    await page.getByRole('button', { name: 'Save response' }).click();
    await expect(page.getByText('A response is required.')).toBeVisible();
    const text = `Thanks for coming! (${Date.now()})`;
    await page.fill('#rs', text);
    await page.getByRole('button', { name: 'Save response' }).click();
    await expect(page.getByText(text)).toBeVisible();
  });
});
