import { APIRequestContext, expect } from '@playwright/test';

/** Buys `qty` tickets of the named type through the public API and pays via the sandbox gateway. Returns the issued ticket codes. */
export async function buyTickets(request: APIRequestContext, eventTitlePrefix: string, typeName: string, qty = 1) {
  const events = await (await request.get('/api/public/events?size=50')).json();
  const ev = events.content.find((e: any) => e.title.startsWith(eventTitlePrefix));
  expect(ev, `event starting with "${eventTitlePrefix}" exists`).toBeTruthy();
  const detail = await (await request.get(`/api/public/events/${ev.id}`)).json();
  const type = detail.ticketTypes.find((t: any) => t.name === typeName);
  const email = `e2e+${Date.now()}${Math.floor(Math.random() * 1e4)}@example.com`;
  const created = await request.post('/api/public/bookings', {
    data: { eventId: ev.id, items: [{ ticketTypeId: type.id, quantity: qty }], customerName: 'E2E Buyer', customerEmail: email },
  });
  expect(created.status()).toBe(201);
  const booking = await created.json();
  const init = await (await request.post('/api/public/payments/initiate', { data: { reference: booking.reference, email, provider: 'sandbox', method: 'CARD' } })).json();
  await request.post(`/api/public/payments/sandbox/${init.providerRef}/complete?success=true`);
  const verified = await (await request.post('/api/public/payments/verify', { data: { reference: booking.reference, email } })).json();
  expect(verified.status).toBe('CONFIRMED');
  return { eventId: ev.id as number, reference: booking.reference as string, email, codes: verified.tickets.map((t: any) => t.code as string) };
}
