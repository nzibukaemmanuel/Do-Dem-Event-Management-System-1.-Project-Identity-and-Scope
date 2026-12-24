import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventDto } from '../../core/models/api.models';
import { BadgeComponent, EventCardComponent, PaginationComponent, SearchInputComponent } from './ui';
import { SkipLinkComponent } from './skip-link';

function mount<T>(type: new () => T, inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(type);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  return fixture;
}

describe('BadgeComponent', () => {
  const tone = (v: string | null) => mount(BadgeComponent, { value: v }).nativeElement.querySelector('.b') as HTMLElement;

  it('formats the label from an enum-like value', () => {
    expect(tone('PARTIALLY_REFUNDED').textContent).toBe('Partially refunded');
    expect(tone('CHECKED_IN').textContent).toBe('Checked in');
  });
  it('maps statuses to tones', () => {
    expect(tone('CONFIRMED').classList).toContain('success');
    expect(tone('PENDING').classList).toContain('warning');
    expect(tone('FAILED').classList).toContain('danger');
    expect(tone('UPCOMING').classList).toContain('info');
    expect(tone('SOMETHING_NEW').classList).toContain('muted');
  });
  it('renders nothing for null', () => { expect(tone(null).textContent).toBe(''); });
});

describe('PaginationComponent', () => {
  it('is hidden for a single page', () => {
    expect(mount(PaginationComponent, { page: 0, totalPages: 1 }).nativeElement.querySelector('nav')).toBeNull();
  });
  it('disables Previous on the first page and Next on the last', () => {
    const first = mount(PaginationComponent, { page: 0, totalPages: 3 }).nativeElement as HTMLElement;
    expect((first.querySelector('[aria-label=Previous]') as HTMLButtonElement).disabled).toBe(true);
    expect((first.querySelector('[aria-label=Next]') as HTMLButtonElement).disabled).toBe(false);
    const last = mount(PaginationComponent, { page: 2, totalPages: 3 }).nativeElement as HTMLElement;
    expect((last.querySelector('[aria-label=Next]') as HTMLButtonElement).disabled).toBe(true);
    expect(last.textContent).toContain('Page 3 of 3');
  });
  it('emits only valid page numbers', () => {
    const f = mount(PaginationComponent, { page: 1, totalPages: 3 });
    const emitted: number[] = [];
    f.componentInstance.pageChange.subscribe(p => emitted.push(p));
    f.componentInstance.go(-1); f.componentInstance.go(3); f.componentInstance.go(2); f.componentInstance.go(0);
    expect(emitted).toEqual([2, 0]);
  });
});

describe('SearchInputComponent', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it('debounces typing into one search event', () => {
    const f = mount(SearchInputComponent);
    const seen: string[] = [];
    f.componentInstance.search.subscribe(v => seen.push(v));
    f.componentInstance.onInput('r'); f.componentInstance.onInput('ro'); f.componentInstance.onInput('rock');
    vi.advanceTimersByTime(299);
    expect(seen).toEqual([]);
    vi.advanceTimersByTime(2);
    expect(seen).toEqual(['rock']);
  });
});

describe('EventCardComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));
  const ev = (over: Partial<EventDto>) => ({
    id: 1, title: 'Night Market', categoryName: 'Food', lifecycle: 'UPCOMING', startAt: '2027-01-01T18:00:00Z', timezone: 'UTC',
    location: 'Accra', minPrice: 30, currency: 'EUR', ...over,
  }) as EventDto;
  const text = (e: EventDto, currency = 'USD') => (mount(EventCardComponent, { event: e, link: '/x', showPrice: true, currency }).nativeElement as HTMLElement).textContent!;

  it('prices in the event currency, not the platform default', () => {
    expect(text(ev({}))).toContain('€30');
    expect(text(ev({}))).not.toContain('$30');
  });
  it('falls back to the supplied currency when the event has none', () => {
    expect(text(ev({ currency: '' }), 'GHS')).toContain('GHS');
  });
  it('shows Free for a zero price and flags cancelled events', () => {
    expect(text(ev({ minPrice: 0 }))).toContain('Free');
    expect(text(ev({ lifecycle: 'CANCELLED' }))).toContain('Cancelled');
  });
  it('shows the start time in the event time zone', () => {
    expect(text(ev({ timezone: 'Asia/Tokyo' }))).toContain('Jan 2, 2027');   // 18:00 UTC is already the 2nd in Tokyo
  });
});

describe('SkipLinkComponent', () => {
  afterEach(() => document.getElementById('main')?.remove());
  it('moves focus to #main without changing the URL', () => {
    const main = document.createElement('main'); main.id = 'main'; main.tabIndex = -1; document.body.appendChild(main);
    const f = mount(SkipLinkComponent);
    const before = location.href;
    (f.nativeElement.querySelector('a') as HTMLAnchorElement).click();
    expect(document.activeElement).toBe(main);
    expect(location.href).toBe(before);
  });
});

import { ConfirmService } from '../../core/services/confirm.service';
import { ToastService } from '../../core/services/toast.service';
import { OverlaysComponent } from './ui';

describe('OverlaysComponent accessibility', () => {
  it('announces errors assertively and other toasts politely, each with a keyboard-reachable dismiss button', () => {
    const f = TestBed.createComponent(OverlaysComponent);
    const toast = TestBed.inject(ToastService);
    toast.error('Payment failed'); toast.success('Saved');
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const roles = Array.from(el.querySelectorAll('.t')).map(t => [t.textContent!.replace('×', '').trim(), t.getAttribute('role')]);
    expect(roles).toEqual([['Payment failed', 'alert'], ['Saved', 'status']]);
    expect(el.querySelectorAll('button[aria-label="Dismiss notification"]').length).toBe(2);
  });

  it('confirm dialog is labelled, Escape cancels it, and Tab cycles inside it', async () => {
    const f = TestBed.createComponent(OverlaysComponent);
    const confirm = TestBed.inject(ConfirmService);
    const answer = confirm.ask({ title: 'Delete event?', message: 'This cannot be undone.', confirmText: 'Delete' });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const dialog = el.querySelector('[role=alertdialog]') as HTMLElement;
    expect(dialog.getAttribute('aria-labelledby')).toBe('dd-confirm-title');
    expect(el.querySelector('#dd-confirm-title')!.textContent).toBe('Delete event?');

    const [cancel, ok] = Array.from(dialog.querySelectorAll('button'));
    ok.focus();
    ok.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(cancel);                       // wrapped from last to first

    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(await answer).toBe(false);
  });
});
