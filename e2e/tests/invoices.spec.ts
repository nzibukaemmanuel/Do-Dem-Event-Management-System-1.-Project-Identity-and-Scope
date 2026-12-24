import { test, expect, login, ORGANIZER } from './helpers';

test.describe('invoices', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, ...ORGANIZER);
    await page.waitForURL(/\/app\//);
    await page.goto('/app/invoices');
  });

  test('lists invoices with totals and opens one with its line items', async ({ page }) => {
    const rows = page.locator('table tbody tr');
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeGreaterThan(3);
    await rows.first().click();
    await expect(page.getByText('Description').first()).toBeVisible();
    await expect(page.getByText('Unit price').first()).toBeVisible();
  });

  test('search narrows the list and shows an empty state for no match', async ({ page }) => {
    const search = page.locator('dd-search-input input');
    await search.fill('zzzz-no-such-invoice');
    await search.press('Enter');
    await expect(page.locator('table tbody tr')).toHaveCount(0);
    await expect(page.getByText(/no invoices/i).first()).toBeVisible();
  });

  test('invoice PDFs are real PDF documents', async ({ page }) => {
    const token = await page.evaluate(() => JSON.parse(localStorage.getItem('dodem.auth') ?? '{}').accessToken);
    const list = await (await page.request.get('/api/invoices?size=1', { headers: { Authorization: `Bearer ${token}` } })).json();
    const id = list.content[0].id;
    const pdf = await page.request.get(`/api/invoices/${id}/pdf`, { headers: { Authorization: `Bearer ${token}` } });
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()['content-type']).toContain('application/pdf');
    expect((await pdf.body()).subarray(0, 4).toString()).toBe('%PDF');
  });

  test('invoices require authentication', async ({ request }) => {
    expect((await request.get('/api/invoices')).status()).toBe(401);
  });
});
