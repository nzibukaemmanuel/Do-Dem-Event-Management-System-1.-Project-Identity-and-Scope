import { test, expect } from './helpers';

// a browser zone (UTC+14) that differs from any seeded event zone, so a wrong conversion cannot pass by luck
test.use({ timezoneId: 'Pacific/Kiritimati' });

test('public event page shows start time in the event time zone, not the browser zone', async ({ page, request }) => {
  const list = await (await request.get('/api/public/events?size=50')).json();
  const ev = list.content.find((e: any) => e.timezone === 'America/Los_Angeles') ?? list.content.find((e: any) => e.timezone !== 'UTC');
  test.skip(!ev, 'no seeded event with a non-UTC zone');
  const expected = new Intl.DateTimeFormat('en-US', { timeZone: ev.timezone, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ev.startAt));
  await page.goto(`/events/${ev.id}`);
  await expect(page.getByRole('heading', { name: ev.title })).toBeVisible();
  await expect(page.getByText(expected, { exact: false }).first()).toBeVisible();
});

test('skip link is the first tab stop and moves focus to the main content', async ({ page }) => {
  await page.goto('/');
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skip).toBeAttached();   // wait for Angular to render before tabbing
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('main#main')).toBeFocused();
  expect(new URL(page.url()).hash).toBe('');
});
