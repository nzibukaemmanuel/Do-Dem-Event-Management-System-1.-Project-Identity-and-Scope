import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RouteFocusService } from './route-focus.service';

describe('RouteFocusService', () => {
  let svc: RouteFocusService;
  beforeEach(() => { TestBed.configureTestingModule({ providers: [provideRouter([])] }); svc = TestBed.inject(RouteFocusService); });
  afterEach(() => { document.body.innerHTML = ''; });

  it('focuses the heading inside <main> and makes it focusable without adding it to the tab order', () => {
    document.body.innerHTML = '<header><h1 id="top">App</h1></header><main id="main"><h1 id="page">Invoices</h1></main>';
    const el = svc.focusHeading();
    expect(el?.id).toBe('page');
    expect(document.activeElement).toBe(el);
    expect(el?.getAttribute('tabindex')).toBe('-1');
  });
  it('falls back to a header heading, then to <main>', () => {
    document.body.innerHTML = '<header><h1 id="top">Dashboard</h1></header><main id="main"><p>no heading</p></main>';
    expect(svc.focusHeading()?.id).toBe('top');
    document.body.innerHTML = '<main id="main"><p>no heading</p></main>';
    expect(svc.focusHeading()?.id).toBe('main');
  });
  it('does nothing on a page without any landmark', () => {
    document.body.innerHTML = '<p>bare</p>';
    expect(svc.focusHeading()).toBeNull();
  });
});
