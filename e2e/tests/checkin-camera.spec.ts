import { test, expect, login, STAFF } from './helpers';
import { buyTickets } from './api-helpers';
import { writeQrVideo } from './qr-video';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const videoPath = join(mkdtempSync(join(tmpdir(), 'dodem-qr-')), 'ticket.y4m');
let code = '';

test.skip(({ browserName }) => browserName !== 'chromium', 'the fake camera video feed is a Chromium-only test device');

test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${videoPath}`] },
  permissions: ['camera'],
});

test.beforeAll(async ({ request }) => {
  const t = await buyTickets(request, 'Champions League', 'Regular', 1);
  code = t.codes[0];
  writeQrVideo(videoPath, code);
});

test('staff scan a ticket QR code with the camera and the ticket is checked in once', async ({ page }) => {
  await login(page, ...STAFF);
  await page.waitForURL(/\/app\/check-in/);
  const opt = page.locator('select option').filter({ hasText: 'Champions League' });
  await page.locator('select').first().selectOption(await opt.getAttribute('value') ?? '');

  await page.getByRole('button', { name: 'Start scanning' }).click();
  await expect(page.getByRole('button', { name: 'Stop scanning' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/checked in|valid/i).first()).toBeVisible({ timeout: 20_000 });

  // the same code scanned again (the camera keeps showing it) is reported as already used, never checked in twice
  await expect(page.getByText(/already/i).first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Stop scanning' }).click();
});
