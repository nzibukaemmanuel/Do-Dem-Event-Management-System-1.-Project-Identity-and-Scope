import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Booking, PageDto } from '../../core/models/api.models';
import { ApiService, Query } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon';
import { LookupService } from '../../shared/components/lookup';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { BadgeComponent, EmptyStateComponent, LoadingComponent, PaginationComponent, SearchInputComponent } from '../../shared/components/ui';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { BookingDetailComponent } from './booking-detail';

@Component({
  selector: 'dd-bookings',
  imports: [DatePipe, FormsModule, IconComponent, BadgeComponent, EmptyStateComponent, LoadingComponent, PaginationComponent, SearchInputComponent, MoneyPipe, BookingDetailComponent],
  template: `
  <div class="toolbar">
    <dd-search-input placeholder="Search reference, name or email" [value]="q" (search)="q=$event; reload()"/>
    <div class="fld"><label for="fe">Event</label><select id="fe" [(ngModel)]="eventId" (ngModelChange)="reload()">
      <option value="">All events</option>@for (e of lookup.events(); track e.id) {<option [value]="e.id">{{ e.title }}</option>}</select></div>
    <div class="fld"><label for="fs">Booking status</label><select id="fs" [(ngModel)]="status" (ngModelChange)="reload()">
      <option value="">All</option>@for (s of statuses; track s) {<option [value]="s">{{ s }}</option>}</select></div>
    <div class="fld"><label for="fp">Payment</label><select id="fp" [(ngModel)]="paymentStatus" (ngModelChange)="reload()">
      <option value="">All</option>@for (s of payStatuses; track s) {<option [value]="s">{{ s }}</option>}</select></div>
    <div class="fld"><label for="ff">From</label><input id="ff" type="date" [(ngModel)]="from" (ngModelChange)="reload()"/></div>
    <div class="fld"><label for="ft">To</label><input id="ft" type="date" [(ngModel)]="to" (ngModelChange)="reload()"/></div>
    <button class="btn ghost" (click)="exportCsv()"><dd-icon name="download" [size]="16"/>Export CSV</button>
  </div>
  @if (error()) {<div class="err-box">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  <div class="card flush">
    @if (loading()) {<dd-loading/>}
    @else if (!rows().length) {<dd-empty icon="bookings" title="No bookings found" text="Try adjusting your filters."/>}
    @else {
      <div class="tbl-wrap collapse"><table class="tbl"><thead><tr><th>Reference</th><th>Customer</th><th>Event</th><th class="num">Tickets</th><th class="num">Total</th><th>Booking</th><th>Payment</th><th>Date</th></tr></thead><tbody>
        @for (b of rows(); track b.id) {
          <tr class="click" tabindex="0" (click)="open.set(b.id)" (keydown.enter)="open.set(b.id)">
            <td><strong>{{ b.reference }}</strong></td><td>{{ b.customerName }}<div class="sub">{{ b.customerEmail }}</div></td><td>{{ b.eventTitle }}</td>
            <td class="num">{{ b.ticketCount }}</td><td class="num">{{ b.totalAmount | money:b.currency }}</td>
            <td><dd-badge [value]="b.status"/></td><td><dd-badge [value]="b.paymentStatus"/></td><td>{{ b.createdAt | date:'MMM d, y, h:mm a' }}</td></tr>}
      </tbody></table></div>
      <div class="mcards">@for (b of rows(); track b.id) {
        <button class="mcard" (click)="open.set(b.id)"><div class="top"><strong>{{ b.reference }}</strong><span>{{ b.totalAmount | money:b.currency }}</span></div>
          <div>{{ b.customerName }}<div class="sub">{{ b.customerEmail }}</div></div><div class="sub">{{ b.eventTitle }} · {{ b.ticketCount }} ticket(s)</div>
          <div class="row"><dd-badge [value]="b.status"/><dd-badge [value]="b.paymentStatus"/><span class="sub">{{ b.createdAt | date:'MMM d, y' }}</span></div></button>}</div>
      <dd-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="page.set($event); load()"/>
    }
  </div>
  <dd-booking-detail [id]="open()" (closed)="open.set(null)" (changed)="load()"/>`,
  styles: [PAGE_CSS],
})
export class BookingsComponent {
  private api = inject(ApiService); private toast = inject(ToastService); lookup = inject(LookupService);
  statuses = ['PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'REFUNDED'];
  payStatuses = ['PENDING', 'SUCCESSFUL', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'];
  q = ''; eventId = ''; status = ''; paymentStatus = ''; from = ''; to = '';
  rows = signal<Booking[]>([]); page = signal(0); totalPages = signal(0); loading = signal(true); error = signal('');
  open = signal<number | null>(null);

  constructor() {
    this.q = inject(ActivatedRoute).snapshot.queryParamMap.get('q') ?? '';
    this.lookup.load();
    this.load();
  }
  private filters(): Query { return { q: this.q, eventId: this.eventId, status: this.status, paymentStatus: this.paymentStatus, from: this.from, to: this.to }; }
  reload() { this.page.set(0); this.load(); }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<PageDto<Booking>>('/bookings', { ...this.filters(), page: this.page(), size: 10 }).subscribe({
      next: p => { this.rows.set(p.content); this.totalPages.set(p.totalPages); this.loading.set(false); },
      error: e => { this.loading.set(false); this.error.set(errorMessage(e)); this.toast.error(errorMessage(e)); },
    });
  }
  exportCsv() { this.api.download('/bookings/export', this.filters(), 'bookings.csv'); }
}
