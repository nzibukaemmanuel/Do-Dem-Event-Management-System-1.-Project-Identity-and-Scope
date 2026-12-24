import { defineConfig, devices } from '@playwright/test';

// Expects the full stack running (scripts/e2e-up.sh, or ng serve + a seeded backend).
// All three engines run by default; pick one with `--project=firefox`.
export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: process.env.BASE_URL ?? 'http://localhost:4200', headless: true, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
