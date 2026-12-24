import { Page, expect, test } from '@playwright/test';
export async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.fill('input[type=email]', email);
  await page.fill('input[type=password]', password);
  await page.click('button[type=submit]');
}
export const ORGANIZER = ['organizer@dodem.test', 'Organizer@1234'] as const;
export const ATTENDEE = ['attendee@dodem.test', 'Attendee@1234'] as const;
export const STAFF = ['staff@dodem.test', 'Staff@1234'] as const;
export { expect, test };
export const ADMIN = ['admin@dodem.test', 'Admin@1234'] as const;
/** Smallest valid PNG (1x1), accepted by the server-side image validator. */
export const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
