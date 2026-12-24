import { test, expect } from './helpers';

test('the app shell is served with a strict CSP and security headers', async ({ request }) => {
  const r = await request.get('/');
  const h = r.headers();
  expect(h['content-security-policy']).toContain("default-src 'self'");
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBeTruthy();
  expect(h['server']).not.toMatch(/\d/); // no nginx version leak
});

test('API responses carry no duplicate security headers and protect private routes', async ({ request }) => {
  const pub = await request.get('/api/public/config');
  expect(pub.ok()).toBeTruthy();
  expect(pub.headersArray().filter(x => x.name.toLowerCase() === 'x-frame-options')).toHaveLength(1);
  expect((await request.get('/api/bookings')).status()).toBe(401);
  // metrics are not proxied publicly: the SPA fallback answers, never Prometheus text
  const m = await request.get('/actuator/prometheus');
  expect(await m.text()).not.toContain('jvm_memory');
});

test('hidden files and swagger are not exposed by the production proxy', async ({ request }) => {
  expect((await request.get('/.env')).status()).toBe(403);
  const docs = await request.get('/v3/api-docs');
  expect(docs.headers()['content-type'] ?? '').not.toContain('json');
});

test('the CSP does not break the app: no violations while browsing', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', m => { if (/Content Security Policy|Refused to/.test(m.text())) violations.push(m.text()); });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.goto('/login');
  expect(violations).toEqual([]);
});
