import AxeBuilder from '@axe-core/playwright';
import { test, expect, login, ADMIN, ORGANIZER } from './helpers';

test('admin prices EUR, organizer sells in EUR, guest sees and books in EUR', async ({ page, browser, request }) => {
  // admin sets a rate through the UI
  await login(page, ...ADMIN);
  await page.waitForURL(/\/app\//);
  await page.goto('/app/admin/currencies');
  await page.fill('#cx-code', 'eur');
  await page.fill('#cx-rate', '2');
  await page.getByRole('button', { name: 'Save rate' }).click();
  await expect(page.getByRole('row', { name: /EUR/ })).toBeVisible();

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(axe.violations.map(v => v.id + ': ' + v.nodes[0].target.join(' '))).toEqual([]);

  // organizer creates an event in EUR
  const org = await (await browser.newContext()).newPage();
  await login(org, ...ORGANIZER);
  await org.waitForURL(/\/app\//);
  const title = `E2E Euro ${Date.now()}`;
  await org.goto('/app/events/new');
  await org.fill('#ef-title', title);
  await org.selectOption('#ef-cat', { index: 1 });
  await org.fill('#ef-loc', 'Euro Hall');
  await org.selectOption('#ef-cur', 'EUR');
  await org.fill('#ef-start', '2027-10-10T18:00');
  await org.fill('#ef-end', '2027-10-10T21:00');
  await org.fill('#ef-cap', '30');
  await org.getByRole('button', { name: 'Create event' }).click();
  await expect(org).toHaveURL(/\/app\/events\/(\d+)$/);
  const eventId = org.url().match(/events\/(\d+)/)![1];
  await org.getByRole('tab', { name: 'Tickets' }).click();
  await org.getByRole('button', { name: /Add ticket type/ }).first().click();
  await org.fill('#tt-name', 'Euro Seat'); await org.fill('#tt-price', '30'); await org.fill('#tt-qty', '10'); await org.fill('#tt-max', '4');
  await org.getByRole('dialog').getByRole('button', { name: 'Add ticket type' }).click();
  await expect(org.getByText('€30.00').first()).toBeVisible();
  await org.getByRole('button', { name: 'Publish' }).click();
  await expect(org.getByText('Published').first()).toBeVisible();

  // the public page and the booking use EUR
  const pub = await request.get(`/api/public/events/${eventId}`);
  const detail = await pub.json();
  expect(detail.currency).toBe('EUR');
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/events/${eventId}`);
  await expect(guest.getByText('€30.00').first()).toBeVisible();

  const email = `eur+${Date.now()}@example.com`;
  const booking = await (await request.post('/api/public/bookings', {
    data: { eventId: Number(eventId), items: [{ ticketTypeId: detail.ticketTypes[0].id, quantity: 1 }], customerName: 'Euro Buyer', customerEmail: email },
  })).json();
  expect(booking.currency).toBe('EUR');

  // a later rate change leaves the booking currency alone (rate freezing itself is covered by BookingFlowIT)
  const tok = (await (await request.post('/api/auth/login', { data: { email: ADMIN[0], password: ADMIN[1] } })).json()).accessToken;
  await request.put('/api/currencies/EUR', { headers: { Authorization: `Bearer ${tok}` }, data: { rateToBase: 7 } });
  const again = await (await request.get(`/api/public/bookings/${booking.reference}?email=${encodeURIComponent(email)}`)).json();
  expect(again.currency).toBe('EUR');
  // restore so other tests see the original rate
  await request.put('/api/currencies/EUR', { headers: { Authorization: `Bearer ${tok}` }, data: { rateToBase: 2 } });
});

test('only an administrator can change exchange rates', async ({ request }) => {
  const tok = (await (await request.post('/api/auth/login', { data: { email: ORGANIZER[0], password: ORGANIZER[1] } })).json()).accessToken;
  const r = await request.put('/api/currencies/USD', { headers: { Authorization: `Bearer ${tok}` }, data: { rateToBase: 12 } });
  expect(r.status()).toBe(403);
  expect((await request.get('/api/currencies')).status()).toBe(401);
});
