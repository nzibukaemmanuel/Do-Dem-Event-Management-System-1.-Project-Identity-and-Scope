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
