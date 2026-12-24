import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../authentication/auth.service';
import { Role } from '../models/api.models';
import { authGuard, guestGuard, roleGuard } from './auth.guards';

function setup(loggedIn: boolean, role: Role | null) {
  const fake = {
    isLoggedIn: () => loggedIn,
    role: () => role,
    hasRole: (...r: Role[]) => !!role && r.includes(role),
    homeFor: (r: Role | null) => (r === 'ATTENDEE' ? '/account' : '/app/dashboard'),
  };
  TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: fake }] });
}
const run = (g: any, url = '/app/x') => TestBed.runInInjectionContext(() => g({} as any, { url } as any));

describe('route guards', () => {
  it('authGuard redirects anonymous users to /login with returnUrl', () => {
    setup(false, null);
    const r = run(authGuard) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(r)).toBe('/login?returnUrl=%2Fapp%2Fx');
  });
  it('authGuard lets signed-in users through', () => {
    setup(true, 'ORGANIZER');
    expect(run(authGuard)).toBe(true);
  });
  it('roleGuard blocks other roles and sends them home', () => {
    setup(true, 'ATTENDEE');
    const r = run(roleGuard('ORGANIZER', 'ADMIN')) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(r)).toBe('/account');
  });
  it('roleGuard allows a permitted role', () => {
    setup(true, 'ADMIN');
    expect(run(roleGuard('ORGANIZER', 'ADMIN'))).toBe(true);
  });
  it('guestGuard bounces signed-in users away from login', () => {
    setup(true, 'ORGANIZER');
    const r = run(guestGuard) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(r)).toBe('/app/dashboard');
  });
});
