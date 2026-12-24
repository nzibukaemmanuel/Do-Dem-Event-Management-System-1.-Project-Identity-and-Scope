import { test, expect, login, ORGANIZER, PNG_1PX } from './helpers';

test.describe('gallery', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, ...ORGANIZER);
    await page.waitForURL(/\/app\//);
    await page.goto('/app/gallery');
    await page.getByRole('button', { name: 'Upload photos' }).click();
    await page.selectOption('#ue', { index: 1 });
  });

  test('organizer uploads a photo, sees it, and deletes it', async ({ page }) => {
    const album = `E2E-${Date.now()}`;
    await page.fill('#ua', album);
    await page.setInputFiles('#uf', { name: 'e2e.png', mimeType: 'image/png', buffer: PNG_1PX });
    await expect(page.getByText('1 file(s) ready')).toBeVisible();
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await page.selectOption('#ga', album);
    const photo = page.getByRole('button', { name: 'Delete photo' });
    await expect(photo).toHaveCount(1);
    await photo.click();
    await page.getByRole('button', { name: /^(Delete|Confirm)/ }).last().click();
    await expect(page.getByRole('button', { name: 'Delete photo' })).toHaveCount(0);
  });

  test('non-image files are rejected before upload', async ({ page }) => {
    await page.setInputFiles('#uf', { name: 'evil.html', mimeType: 'text/html', buffer: Buffer.from('<script>alert(1)</script>') });
    await expect(page.getByText(/evil\.html/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload', exact: true })).toBeDisabled();
  });

  test('a file whose bytes are not an image is refused by the server', async ({ page }) => {
    await page.setInputFiles('#uf', { name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('this is not a png at all, just text') });
    if (await page.getByRole('button', { name: 'Upload', exact: true }).isEnabled()) {
      await page.getByRole('button', { name: 'Upload', exact: true }).click();
    }
    await expect(page.getByText(/does not match|not a valid image|could not|failed/i).first()).toBeVisible();
  });
});
