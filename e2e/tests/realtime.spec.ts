import { test, expect, login, ORGANIZER } from './helpers';
import { buyTickets } from './api-helpers';

test('notification badge updates live over SSE, without reload or the 30s poll', async ({ page, request }) => {
  await login(page, ...ORGANIZER);
  await page.waitForURL(/\/app\//);
  // start from zero unread so the assertion cannot be satisfied by a stale or capped (9+) badge
  const tok = await (await request.post('/api/auth/login', { data: { email: ORGANIZER[0], password: ORGANIZER[1] } })).json();
  await request.post('/api/notifications/read-all', { headers: { Authorization: 'Bearer ' + tok.accessToken } });
  const bell = page.getByRole('button', { name: 'Notifications' });
  await expect(bell).toBeVisible();
  const read = async () => Number(((await bell.locator('i.dot').textContent().catch(() => '0')) ?? '0').replace('+', '')) || 0;

  // wait until the stream is connected, then buy a ticket from outside the browser
  const stream = page.waitForResponse(r => r.url().endsWith('/api/notifications/stream'));
  await page.reload();
  expect((await stream).status()).toBe(200);
  const start = Date.now();
  await buyTickets(request, 'Champions League', 'Regular', 1);

  await expect.poll(read, { timeout: 12_000, message: 'badge should rise via push' }).toBeGreaterThan(0);
  expect(Date.now() - start).toBeLessThan(15_000);
});
