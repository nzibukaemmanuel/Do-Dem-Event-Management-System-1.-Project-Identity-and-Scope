import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { EventFormComponent } from './event-form';

describe('EventFormComponent', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  function mount(inputs: Record<string, unknown> = {}) {
    const f = TestBed.createComponent(EventFormComponent);
    for (const [k, v] of Object.entries(inputs)) f.componentRef.setInput(k, v);
    f.detectChanges();
    http.expectOne('/api/currencies').flush({ base: 'USD', rates: [{ currency: 'EUR', rateToBase: 2, updatedAt: '', autoUpdate: false, source: 'MANUAL' }], feedEnabled: false });
    http.expectOne('/api/public/categories').flush([{ id: 3, name: 'Music' }]);
    http.expectOne('/api/public/venues').flush([]);
    f.detectChanges();
    return f;
  }

  const fill = (c: EventFormComponent, over: Record<string, unknown> = {}) =>
    c.form.patchValue({ title: '  Night Market ', categoryId: 3, startAt: '2027-05-01T18:00', endAt: '2027-05-01T21:00', capacity: 120, timezone: 'Africa/Accra', ...over } as never);

  it('only offers currencies an administrator has priced, plus the platform default', () => {
    const f = mount();
    const options = Array.from((f.nativeElement as HTMLElement).querySelectorAll('#ef-cur option')).map(o => o.textContent!.trim());
    expect(options).toEqual(['Platform default (USD)', 'EUR']);
  });

  it('refuses to submit an incomplete form and does not call the server', () => {
    const f = mount();
    f.componentInstance.save();
    http.expectNone('/api/events');
    expect(f.componentInstance.formError()).toContain('fix the highlighted');
    expect(f.componentInstance.bad('title')).toBe(true);
  });

  it('rejects an end time before the start time', () => {
    const f = mount();
    fill(f.componentInstance, { startAt: '2027-05-01T18:00', endAt: '2027-05-01T17:00' });
    expect(f.componentInstance.form.errors?.['endBeforeStart']).toBeTruthy();
    f.componentInstance.save();
    http.expectNone('/api/events');
  });

  it('sends a trimmed title, instants converted from the event zone, and the chosen currency', () => {
    const f = mount();
    fill(f.componentInstance, { currency: 'EUR', timezone: 'Asia/Tokyo' });
    f.componentInstance.save();
    const req = http.expectOne('/api/events');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.title).toBe('Night Market');
    expect(req.request.body.startAt).toBe('2027-05-01T09:00:00.000Z');       // 18:00 in Tokyo (UTC+9)
    expect(req.request.body.endAt).toBe('2027-05-01T12:00:00.000Z');
    expect(req.request.body.currency).toBe('EUR');
    expect(req.request.body.timezone).toBe('Asia/Tokyo');
    expect(req.request.body.capacity).toBe(120);
  });

  it('leaves the currency out when the platform default is chosen', () => {
    const f = mount();
    fill(f.componentInstance, { currency: '' });
    f.componentInstance.save();
    expect(http.expectOne('/api/events').request.body.currency).toBeUndefined();
  });

  it('shows the event\'s own zone when editing and updates with PUT', () => {
    const f = TestBed.createComponent(EventFormComponent);
    f.componentRef.setInput('id', '7');
    f.detectChanges();
    http.expectOne('/api/currencies').flush({ base: 'USD', rates: [], feedEnabled: false });
    http.expectOne('/api/public/categories').flush([{ id: 3, name: 'Music' }]);
    http.expectOne('/api/public/venues').flush([]);
    http.expectOne('/api/events/7').flush({ id: 7, title: 'Old', categoryId: 3, startAt: '2027-05-01T09:00:00Z', endAt: '2027-05-01T12:00:00Z', capacity: 50,
      timezone: 'Asia/Tokyo', currency: 'EUR', featured: false });
    f.detectChanges();
    expect(f.componentInstance.form.value.startAt).toBe('2027-05-01T18:00');     // shown in Tokyo time, not the browser's
    expect(f.componentInstance.form.value.currency).toBe('EUR');
    f.componentInstance.save();
    expect(http.expectOne('/api/events/7').request.method).toBe('PUT');
  });

  it('puts a server-side field error on the field instead of a generic message', () => {
    const f = mount();
    fill(f.componentInstance);
    f.componentInstance.save();
    http.expectOne('/api/events').flush({ message: 'Validation failed', errors: { title: 'An event with this title already exists' } }, { status: 400, statusText: 'Bad Request' });
    expect(f.componentInstance.saving()).toBe(false);
    expect(f.componentInstance.msg('title')).toBe('An event with this title already exists');
    expect(f.componentInstance.formError()).not.toBe('');
  });
});
