import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/authentication/auth.service';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { errorMessage } from '../../core/services/error.util';
import { Booking, PageDto } from '../../core/models/api.models';
import { EmptyStateComponent, LoadingComponent } from '../../shared/components/ui';
import { IconComponent } from '../../shared/components/icon';
import { BookingCardComponent } from './booking-card';

interface Eligible { eventId: number; title: string; endAt: string; }

@Component({
  selector: 'dd-account-home',
  imports: [RouterLink, LoadingComponent, EmptyStateComponent, IconComponent, BookingCardComponent],
  template: `
    <div class="hello dd-card"><div><h2>Hello, {{ firstName() }}</h2><p>Here is what is coming up for you.</p></div><a class="dd-btn" routerLink="/">Discover events</a></div>
    <div class="links">
      <a routerLink="/account/bookings" class="dd-card"><dd-icon name="ticket"/> My bookings</a>
      <a routerLink="/account/payments" class="dd-card"><dd-icon name="financials"/> Payments</a>
      <a routerLink="/account/feedback" class="dd-card"><dd-icon name="feedback"/> Feedback</a>
      <a routerLink="/account/profile" class="dd-card"><dd-icon name="user"/> Profile</a>
    </div>
    <h2>Upcoming tickets</h2>
    @if (loading()) {<dd-loading/>}
    @else if (error()) {<div class="dd-card err" role="alert">{{ error() }} <button class="dd-btn dd-btn--ghost" (click)="load()">Retry</button></div>}
    @else if (!upcoming().length) {<dd-empty icon="ticket" title="No upcoming bookings" text="Find an event and your tickets will show up here."><a class="dd-btn" routerLink="/">Browse events</a></dd-empty>}
    @else {<div class="grid">@for (b of upcoming(); track b.id) {<dd-booking-card [booking]="b"/>}</div>}
    @if (eligible().length) {<h2>Tell us how it went</h2>
      <div class="dd-card"><p>These events are waiting for your feedback.</p>
        @for (e of eligible(); track e.eventId) {<a class="el" routerLink="/account/feedback"><span>{{ e.title }}</span><span class="go">Leave feedback &rarr;</span></a>}</div>}`,
  styles: [`.hello{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:16px;background:linear-gradient(135deg,var(--dd-navy),#2c2d52);color:#fff}
    .hello p{color:var(--dd-track);margin:4px 0 0}.hello .dd-btn{display:inline-block;line-height:1.9}
    .links{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:8px}.links a{display:flex;gap:10px;align-items:center;font-weight:600;min-height:56px}.links dd-icon{color:var(--dd-primary-text)}
    h2{font-size:18px;margin:22px 0 12px}.hello h2{margin:0;font-size:22px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px}
    .err{color:var(--dd-danger-text);display:flex;gap:12px;align-items:center;flex-wrap:wrap}.el{display:flex;justify-content:space-between;gap:10px;padding:12px 0;border-top:1px solid var(--dd-border);min-height:44px;align-items:center}.go{color:var(--dd-primary-text);font-weight:600}
    @media(max-width:420px){.grid{grid-template-columns:1fr}}`],
})
export class AccountHomeComponent {
  private api = inject(ApiService); private toast = inject(ToastService); private auth = inject(AuthService);
  upcoming = signal<Booking[]>([]); eligible = signal<Eligible[]>([]); loading = signal(true); error = signal('');
  firstName = () => (this.auth.user()?.fullName ?? '').split(' ')[0] || 'there';
  constructor() { this.load(); }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<PageDto<Booking>>('/me/bookings', { scope: 'upcoming', size: 6 }).subscribe({
      next: r => { this.upcoming.set(r.content.filter(b => b.status === 'CONFIRMED')); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e)); this.toast.error(this.error()); this.loading.set(false); },
    });
    this.api.get<Eligible[]>('/me/feedback/eligible').subscribe({ next: r => this.eligible.set(r), error: () => undefined });
  }
}
