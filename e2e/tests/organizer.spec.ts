import { test, expect, login, ORGANIZER } from './helpers';

test('organizer creates, prices and publishes an event; guest books it; organizer checks in and refunds', async ({ page, browser }) => {
  const title = `E2E Summit ${Date.now()}`;
  await login(page, ...ORGANIZER);
  await page.waitForURL(/\/app\/dashboard/);

  // 1. create the event (in an explicit time zone)
  await page.goto('/app/events/new');
  await page.fill('#ef-title', title);
  await page.selectOption('#ef-cat', { index: 1 });
  await page.fill('#ef-loc', 'E2E Hall, Accra');
  await page.selectOption('#ef-tz', 'Africa/Accra');
  await page.fill('#ef-start', '2027-09-10T18:00');
  await page.fill('#ef-end', '2027-09-10T21:00');
  await page.fill('#ef-cap', '50');
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page).toHaveURL(/\/app\/events\/(\d+)$/);
  const eventId = page.url().match(/events\/(\d+)/)![1];

  // 2. add a ticket type
  await page.getByRole('tab', { name: 'Tickets' }).click();
  await page.getByRole('button', { name: /Add ticket type/ }).first().click();
  await page.fill('#tt-name', 'General');
  await page.fill('#tt-price', '25');
  await page.fill('#tt-qty', '20');
  await page.fill('#tt-max', '4');
  await page.getByRole('dialog').getByRole('button', { name: 'Add ticket type' }).click();
  await expect(page.getByText('General').first()).toBeVisible();

  // 3. publish
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Published').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeVisible(); // no tickets sold yet

  // 4. a guest buys 2 tickets and pays through the sandbox gateway
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/events/${eventId}`);
  await expect(guest.getByRole('heading', { name: title })).toBeVisible();
  await guest.getByRole('button', { name: 'Increase quantity' }).first().click();
  await guest.getByRole('button', { name: 'Increase quantity' }).first().click();
  await guest.getByRole('button', { name: 'Book tickets' }).click();
  await guest.fill('#cn', 'Guest Buyer');
  await guest.fill('#ce', `guest+${Date.now()}@example.com`);
  await guest.fill('#cp', '+233240000001');
  await guest.fill('#an0', 'Guest One');
  await guest.fill('#an1', 'Guest Two');
  await guest.getByRole('button', { name: 'Continue to payment' }).click();
  await guest.getByRole('button', { name: /^Pay / }).click();
  await guest.getByRole('button', { name: 'Approve payment' }).click();
  await expect(guest.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible({ timeout: 30_000 });
  const codes = await guest.locator('code').allTextContents();
  const reference = guest.url().split('/booking/')[1].split('?')[0];
  expect(codes.length).toBeGreaterThanOrEqual(2);

  // 5. the event can no longer be deleted
  await page.reload();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);

  // 6. check in one ticket manually; a second scan of the same ticket is rejected
  await page.goto('/app/check-in');
  const opt = page.locator('select option').filter({ hasText: title });
  await page.locator('select').first().selectOption(await opt.getAttribute('value') ?? { label: await opt.textContent() ?? '' });
  await page.getByPlaceholder('e.g. DD-ABC123').fill(codes[0].trim());
  await page.locator('form').getByRole('button', { name: 'Check in' }).click();
  await expect(page.getByText(/checked in/i).first()).toBeVisible();
  await page.getByPlaceholder('e.g. DD-ABC123').fill(codes[0].trim());
  await page.locator('form').getByRole('button', { name: 'Check in' }).click();
  await expect(page.getByText(/already/i).first()).toBeVisible();

  // 7. refund the booking from the back office
  await page.goto('/app/bookings');
  await page.locator('dd-search-input input').fill(reference);
  await page.keyboard.press('Enter');
  await page.getByText(reference).first().click();
  await page.getByRole('button', { name: 'Refund', exact: true }).click();
  await page.getByRole('button', { name: 'Issue refund' }).click();
  // the guest sees the refund on their confirmation page, and the tickets are no longer valid
  await guest.reload();
  await expect(guest.getByRole('heading', { name: /refunded|cancelled/i })).toBeVisible({ timeout: 15_000 });
});
