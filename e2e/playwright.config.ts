import { defineConfig } from '@playwright/test';
// Expects the full stack running (docker compose with SEED_DEMO_DATA=true, or ng serve + backend).
export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  workers: 1,
  use: { baseURL: process.env.BASE_URL ?? 'http://localhost:4200', headless: true },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
