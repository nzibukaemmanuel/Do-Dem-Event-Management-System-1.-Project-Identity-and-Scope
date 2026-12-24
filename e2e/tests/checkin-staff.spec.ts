import { test, expect, login, STAFF, ORGANIZER } from './helpers';
import { buyTickets } from './api-helpers';

async function token(request: any, [email, password]: readonly [string, string]) {
  return (await (await request.post('/api/auth/login', { data: { email, password } })).json()).accessToken as string;
}

test.describe('staff check-in (manual entry and access control)', () => {
  test('camera permission denied shows guidance and manual entry still works', async ({ page, request }) => {
    const { codes } = await buyTickets(request, 'Champions League', 'Regular', 1);
    await login(page, ...STAFF);
    await page.waitForURL(/\/app\/check-in/);
    const opt = page.locator('select option').filter({ hasText: 'Champions League' });
    await page.locator('select').first().selectOption(await opt.getAttribute('value') ?? '');

    await page.getByRole('button', { name: 'Start scanning' }).click();
    await expect(page.getByText(/denied|not supported|No camera|Could not start/i).first()).toBeVisible({ timeout: 15_000 });

    await page.getByPlaceholder('e.g. DD-ABC123').fill(codes[0]);
    await page.locator('form').getByRole('button', { name: 'Check in' }).click();
    await expect(page.getByText(/checked in/i).first()).toBeVisible();
  });

  test('an unknown code is reported as invalid', async ({ page }) => {
    await login(page, ...STAFF);
    await page.waitForURL(/\/app\/check-in/);
    const opt = page.locator('select option').filter({ hasText: 'Champions League' });
    await page.locator('select').first().selectOption(await opt.getAttribute('value') ?? '');
    await page.getByPlaceholder('e.g. DD-ABC123').fill('NOT-A-REAL-TICKET');
    await page.locator('form').getByRole('button', { name: 'Check in' }).click();
    await expect(page.getByText(/invalid|not found|unknown/i).first()).toBeVisible();
  });

  test('staff only see the events they are assigned to', async ({ page, request }) => {
    await login(page, ...STAFF);
    await page.waitForURL(/\/app\/check-in/);
    const options = await page.locator('select option').allTextContents();
    expect(options.some(o => o.includes('Champions League'))).toBeTruthy();
    expect(options.length).toBeLessThan(8); // the organizer has 10+ events; staff are assigned to a few
    // and the API refuses scans for events they are not assigned to
    const t = await token(request, STAFF);
    const events = await (await request.get('/api/public/events?size=50')).json();
    const other = events.content.find((e: any) => !options.some(o => o.includes(e.title)));
    const r = await request.post('/api/checkin/validate', { headers: { Authorization: `Bearer ${t}` }, data: { eventId: other.id, code: 'X' } });
    expect(r.status()).toBe(403);
  });

  test('a ticket from a cancelled booking is never admitted', async ({ request }) => {
    const bought = await buyTickets(request, 'Champions League', 'Regular', 1);
    const org = await token(request, ORGANIZER);
    const booking = await (await request.get(`/api/public/bookings/${bought.reference}?email=${encodeURIComponent(bought.email)}`)).json();
    const cancel = await request.post(`/api/bookings/${booking.id}/cancel`, { headers: { Authorization: `Bearer ${org}` }, data: { reason: 'e2e' } });
    expect(cancel.ok()).toBeTruthy();
    const staff = await token(request, STAFF);
    const scan = await (await request.post('/api/checkin/validate', { headers: { Authorization: `Bearer ${staff}` }, data: { eventId: bought.eventId, code: bought.codes[0] } })).json();
    expect(scan.result).not.toBe('CHECKED_IN');
  });

  test('scanning requires authentication', async ({ request }) => {
    expect((await request.post('/api/checkin/validate', { data: { eventId: 1, code: 'X' } })).status()).toBe(401);
  });
});
