import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { CalendarItem } from '../../core/models/api.models';
import { CalendarComponent } from './calendar';

const item = (over: Partial<CalendarItem>): CalendarItem => ({
  kind: 'EVENT', id: 1, eventId: 1, title: 'Gig', startAt: '2027-03-10T12:00:00Z', endAt: '2027-03-10T14:00:00Z', status: 'UPCOMING', timezone: 'UTC', ...over,
});

describe('CalendarComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  function mount(items: CalendarItem[] = []) {
    const f = TestBed.createComponent(CalendarComponent);
    f.detectChanges();
    http.expectOne(r => r.url === '/api/calendar').flush(items);
    f.detectChanges();
    return f.componentInstance;
  }

  it('lays the month out in whole weeks starting on Sunday and asks for exactly that range', () => {
    const f = TestBed.createComponent(CalendarComponent);
    const c = f.componentInstance;
    c.cursor.set(new Date(2027, 2, 1));            // March 2027 starts on a Monday
    f.detectChanges();
    const req = http.expectOne(r => r.url === '/api/calendar');
    const days = c.days();
    expect(days.length % 7).toBe(0);
    expect(days[0].getDay()).toBe(0);
    expect(days[0].getDate()).toBe(28);            // Sun 28 Feb
    expect(days[days.length - 1].getDay()).toBe(6);
    expect(new Date(req.request.params.get('from')!).getTime()).toBe(new Date(2027, 1, 28).getTime());
    req.flush([]);
  });

  it('puts an item on the day it has in its own zone, not in the viewer\'s', () => {
    // 12:00Z is already 02:00 on the 11th in UTC+14 and still 01:00 on the 10th in UTC-11, whatever zone this test runs in
    const c = mount([item({ id: 1, title: 'Kiritimati', timezone: 'Pacific/Kiritimati' }), item({ id: 2, title: 'Pago Pago', timezone: 'Pacific/Pago_Pago' })]);
    const titles = (y: number, m: number, d: number) => c.forDay(new Date(y, m, d)).map(i => i.title);
    expect(titles(2027, 2, 11)).toEqual(['Kiritimati']);
    expect(titles(2027, 2, 10)).toEqual(['Pago Pago']);
  });

  it('spreads a multi-day item over each day it occupies but not onto the day it ends at midnight', () => {
    const c = mount([item({ startAt: '2027-03-10T20:00:00Z', endAt: '2027-03-12T00:00:00Z' })]);
    const has = (d: number) => c.forDay(new Date(2027, 2, d)).length;
    expect([has(10), has(11), has(12)]).toEqual([1, 1, 0]);
  });

  it('positions items on a 48px-per-hour grid and gives overlapping items separate lanes', () => {
    const c = mount([
      item({ id: 1, title: 'A', startAt: '2027-03-10T09:00:00Z', endAt: '2027-03-10T11:00:00Z' }),
      item({ id: 2, title: 'B', startAt: '2027-03-10T10:00:00Z', endAt: '2027-03-10T12:00:00Z' }),
      item({ id: 3, title: 'C', startAt: '2027-03-10T13:00:00Z', endAt: '2027-03-10T14:00:00Z' }),
    ]);
    const p = c.placed(new Date(2027, 2, 10));
    const by = Object.fromEntries(p.map(x => [x.it.title, x]));
    expect(by['A'].top).toBe(9 * 48);
    expect(by['A'].height).toBe(2 * 48 - 2);
    expect(by['A'].width).toBe(50); expect(by['B'].width).toBe(50);
    expect(by['A'].left).not.toBe(by['B'].left);
    expect(by['C'].width).toBe(100);                 // alone in its slot, full width
  });

  it('gives a very short item a minimum height so it can still be clicked', () => {
    const c = mount([item({ startAt: '2027-03-10T09:00:00Z', endAt: '2027-03-10T09:05:00Z' })]);
    expect(c.placed(new Date(2027, 2, 10))[0].height).toBeGreaterThanOrEqual(20);
  });

  it('moves by a month, week or day and reloads for the new range', () => {
    const c = mount();
    const month = c.cursor().getMonth();
    c.move(1);
    http.expectOne(r => r.url === '/api/calendar').flush([]);
    expect(c.cursor().getMonth()).toBe((month + 1) % 12);
    c.setView('day'); http.expectOne(r => r.url === '/api/calendar').flush([]);
    const before = c.cursor().getTime();
    c.move(1); http.expectOne(r => r.url === '/api/calendar').flush([]);
    expect(c.cursor().getTime() - before).toBeGreaterThanOrEqual(23 * 3600_000);
  });

  it('shows the error and not an empty calendar when loading fails', () => {
    const f = TestBed.createComponent(CalendarComponent);
    f.detectChanges();
    http.expectOne(r => r.url === '/api/calendar').flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    expect(f.componentInstance.error()).not.toBe('');
    expect(f.componentInstance.loading()).toBe(false);
  });
});
