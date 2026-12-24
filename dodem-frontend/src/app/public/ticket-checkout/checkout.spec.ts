import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CheckoutComponent } from './checkout';

const event = (over: Record<string, unknown> = {}) => ({
  id: 5, title: 'Euro Night', lifecycle: 'UPCOMING', salesOpen: true, currency: 'EUR', timezone: 'Europe/Paris', startAt: '2027-05-01T18:00:00Z',
  ticketTypes: [
    { id: 11, name: 'Regular', price: 20, onSale: true, available: 50, maxPerBooking: 4 },
    { id: 12, name: 'VIP', price: 55.5, onSale: true, available: 2, maxPerBooking: 10 },
    { id: 13, name: 'Sold out', price: 5, onSale: true, available: 0, maxPerBooking: 4 },
  ], ...over,
});

describe('CheckoutComponent', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => sessionStorage.clear());

  function mount(t: string | undefined, ev: object = event()) {
    const f = TestBed.createComponent(CheckoutComponent);
    f.componentRef.setInput('id', '5');
    if (t !== undefined) f.componentRef.setInput('t', t);
    f.detectChanges();
    http.expectOne('/api/public/events/5').flush(ev);
    f.detectChanges();
    return f;
  }

  it('prices the order in the event currency from the selection in the link', () => {
    const c = mount('11:2,12:1').componentInstance;
    expect(c.currency()).toBe('EUR');
    expect(c.lines().map(l => [l.name, l.quantity])).toEqual([['Regular', 2], ['VIP', 1]]);
    expect(c.total()).toBeCloseTo(95.5, 2);
    expect(c.attendees.length).toBe(3);
  });

  it('caps quantity at what is available and per booking, and drops tickets that are sold out', () => {
    const c = mount('11:9,12:5,13:1').componentInstance;
    expect(c.lines().map(l => [l.name, l.quantity])).toEqual([['Regular', 4], ['VIP', 2]]);
  });

  it('explains an empty or invalid selection instead of showing a blank form', () => {
    expect(mount('999:1').componentInstance.loadError()).toContain('No tickets selected');
    expect(mount(undefined).componentInstance.loadError()).toContain('No tickets selected');
  });

  it('refuses to check out an event whose sales are closed or that is cancelled', () => {
    expect(mount('11:1', event({ salesOpen: false })).componentInstance.loadError()).toContain('not currently available');
    expect(mount('11:1', event({ lifecycle: 'CANCELLED' })).componentInstance.loadError()).toContain('not currently available');
  });

  it('does not reserve until the buyer details are valid', () => {
    const c = mount('11:1').componentInstance;
    c.reserve();
    http.expectNone('/api/public/bookings');
    expect(c.formError()).toContain('highlighted');
    expect(c.bad('email')).toBe(true);
  });

  it('reserves with trimmed details, then keeps the pending booking so a reload resumes it', () => {
    const c = mount('11:1').componentInstance;
    c.form.patchValue({ name: ' Ama Mensah ', email: 'ama@example.com', phone: '+233 24 000 0001' });
    c.attendees.at(0).patchValue({ name: 'Ama Mensah' });
    c.reserve();
    const req = http.expectOne('/api/public/bookings');
    expect(req.request.body).toMatchObject({ eventId: 5, customerName: 'Ama Mensah', customerEmail: 'ama@example.com', items: [{ ticketTypeId: 11, quantity: 1 }] });
    req.flush({ reference: 'DD-1', status: 'PENDING', customerEmail: 'ama@example.com', totalAmount: 20, currency: 'EUR', items: [], expiresAt: new Date(Date.now() + 900_000).toISOString() });
    http.expectOne('/api/public/payments/methods').flush([{ id: 'sandbox', label: 'Sandbox' }]);
    expect(c.booking()?.reference).toBe('DD-1');
    expect(JSON.parse(sessionStorage.getItem('dodem.checkout.5')!)).toEqual({ reference: 'DD-1', email: 'ama@example.com' });
    expect(c.method()).toBe('sandbox');            // a single method is preselected
  });

  it('shows the server\'s reason when a reservation is refused (e.g. sold out meanwhile)', () => {
    const c = mount('11:1').componentInstance;
    c.form.patchValue({ name: 'A B', email: 'a@b.co', phone: '0240000001' });
    c.attendees.at(0).patchValue({ name: 'A B' });
    c.reserve();
    http.expectOne('/api/public/bookings').flush({ message: 'Not enough tickets left for Regular' }, { status: 409, statusText: 'Conflict' });
    expect(c.formError()).toContain('Not enough tickets');
    expect(c.busy()).toBe(false);
  });

  it('asks for a phone number only for mobile-money methods', () => {
    const c = mount('11:1').componentInstance;
    c.method.set('card'); expect(c.needsPhone()).toBe(false);
    c.method.set('mtn-momo'); expect(c.needsPhone()).toBe(true);
    c.method.set('airtel-money'); expect(c.needsPhone()).toBe(true);
  });

  it('counts the reservation down and treats a lapsed hold as expired', () => {
    const c = mount('11:1').componentInstance;
    c.booking.set({ reference: 'DD-2', status: 'PENDING', expiresAt: new Date(Date.now() + 125_000).toISOString() } as never);
    c.now.set(Date.now());
    expect(c.expired()).toBe(false);
    expect(c.clock()).toMatch(/^2:0\d$/);
    c.now.set(Date.now() + 200_000);
    expect(c.expired()).toBe(true);
    expect(c.clock()).toBe('0:00');
  });
});
