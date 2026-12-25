import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { errorMessage } from '../../core/services/error.util';
import { Booking, PageDto } from '../../core/models/api.models';
import { EmptyStateComponent, LoadingComponent, PaginationComponent } from '../../shared/components/ui';
import { BookingCardComponent } from './booking-card';

@Component({
  selector: 'dd-my-bookings',
  imports: [RouterLink, LoadingComponent, EmptyStateComponent, PaginationComponent, BookingCardComponent],
  template: `
    <div class="tabs" role="tablist">@for (s of scopes; track s.id) {<button role="tab" [attr.aria-selected]="scope()===s.id" [class.on]="scope()===s.id" (click)="setScope(s.id)">{{ s.label }}</button>}</div>
    @if (loading()) {<dd-loading/>}
    @else if (error()) {<div class="dd-card err" role="alert">{{ error() }} <button class="dd-btn dd-btn--ghost" (click)="load()">Retry</button></div>}
    @else if (!items().length) {<dd-empty icon="ticket" title="No bookings found" text="Your bookings will appear here."><a class="dd-btn" routerLink="/">Browse events</a></dd-empty>}
    @else {<div class="grid">@for (b of items(); track b.id) {<dd-booking-card [booking]="b"/>}</div>
      <dd-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="goPage($event)"/>}`,
  styles: [`.tabs{display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap}.tabs button{border:1px solid var(--dd-border);background:var(--dd-surface);border-radius:999px;padding:8px 18px;min-height:40px;font-weight:500}
    .tabs button.on{background:var(--dd-primary-strong);border-color:var(--dd-primary-strong);color:#fff}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px}
    .err{color:var(--dd-danger-text);display:flex;gap:12px;align-items:center;flex-wrap:wrap}@media(max-width:420px){.grid{grid-template-columns:1fr}}`],
})
export class MyBookingsComponent {
  private api = inject(ApiService); private toast = inject(ToastService);
  scopes = [{ id: 'all', label: 'All' }, { id: 'upcoming', label: 'Upcoming' }, { id: 'past', label: 'Past' }];
  scope = signal('all'); page = signal(0); totalPages = signal(0); items = signal<Booking[]>([]); loading = signal(true); error = signal('');
  constructor() { this.load(); }
  setScope(s: string) { this.scope.set(s); this.page.set(0); this.load(); }
  goPage(p: number) { this.page.set(p); this.load(); }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<PageDto<Booking>>('/me/bookings', { scope: this.scope(), page: this.page(), size: 10 }).subscribe({
      next: r => { this.items.set(r.content); this.totalPages.set(r.totalPages); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e)); this.toast.error(this.error()); this.loading.set(false); },
    });
  }
}
