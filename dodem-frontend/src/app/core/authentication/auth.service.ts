import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, finalize, shareReplay, tap } from 'rxjs';
import { AuthResponse, Role, User } from '../models/api.models';

const KEY = 'dodem.auth';

interface Stored { accessToken: string; refreshToken: string; user: User; }

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private state = signal<Stored | null>(this.load());
  private refreshing$: Observable<AuthResponse> | null = null;

  readonly user = computed(() => this.state()?.user ?? null);
  readonly isLoggedIn = computed(() => !!this.state());
  readonly role = computed(() => this.user()?.role ?? null);
  /** Organizers and officers; check-in officers only get the door screen. */
  readonly isStaffSide = computed(() => !['ATTENDEE', 'STAFF', null].includes(this.role()));

  get accessToken(): string | null { return this.state()?.accessToken ?? null; }
  get refreshToken(): string | null { return this.state()?.refreshToken ?? null; }
  hasRole(...roles: Role[]): boolean { const r = this.role(); return !!r && roles.includes(r); }

  /** Where each role lands after signing in. */
  homeFor(role: Role | null): string {
    switch (role) {
      case 'ADMIN': case 'ORGANIZER': return '/app/dashboard';
      case 'STAFF': return '/app/check-in';
      case 'OPERATIONS': return '/app/events';
      case 'FINANCE': return '/app/financials';
      case 'SUPPORT': return '/app/bookings';
      case 'CLIENT_RELATIONS': return '/app/admin/clients';
      case 'MARKETING': return '/app/gallery';
      default: return '/account';
    }
  }

  login(email: string, password: string) {
    return this.http.post<AuthResponse>('/api/auth/login', { email, password }).pipe(tap(r => this.store(r)));
  }
  register(body: { fullName: string; email: string; password: string; phone?: string; role?: Role }) {
    return this.http.post<AuthResponse>('/api/auth/register', body).pipe(tap(r => this.store(r)));
  }
  /** Single-flight refresh so parallel 401s share one request. */
  refresh(): Observable<AuthResponse> {
    if (!this.refreshing$) {
      this.refreshing$ = this.http.post<AuthResponse>('/api/auth/refresh', { refreshToken: this.refreshToken }).pipe(
        tap(r => this.store(r)), finalize(() => (this.refreshing$ = null)), shareReplay(1));
    }
    return this.refreshing$;
  }
  logout(redirect = true) {
    const rt = this.refreshToken;
    if (rt) this.http.post('/api/auth/logout', { refreshToken: rt }).subscribe({ error: () => undefined });
    this.clear();
    if (redirect) this.router.navigate(['/login']);
  }
  updateUser(u: User) { const s = this.state(); if (s) this.persist({ ...s, user: u }); }
  clear() { localStorage.removeItem(KEY); this.state.set(null); }

  private store(r: AuthResponse) { this.persist({ accessToken: r.accessToken, refreshToken: r.refreshToken, user: r.user }); }
  private persist(s: Stored) { localStorage.setItem(KEY, JSON.stringify(s)); this.state.set(s); }
  private load(): Stored | null { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } }
}
