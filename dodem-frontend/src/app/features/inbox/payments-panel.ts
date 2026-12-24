import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PageDto, PaymentRow } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { BadgeComponent, EmptyStateComponent, LoadingComponent, PaginationComponent } from '../../shared/components/ui';
import { MoneyPipe } from '../../shared/pipes/money.pipe';

/** Payments tracker shown in the inbox page (GET /payments). */
@Component({
  selector: 'dd-payments-panel',
  imports: [DatePipe, FormsModule, BadgeComponent, EmptyStateComponent, LoadingComponent, PaginationComponent, MoneyPipe],
  template: `
  <div class="toolbar"><div class="fld"><label for="pst">Status</label><select id="pst" [(ngModel)]="status" (ngModelChange)="page.set(0); load()">
    <option value="">All</option>@for (s of statuses; track s) {<option [value]="s">{{ s }}</option>}</select></div></div>
  @if (error()) {<div class="err-box">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  <div class="card flush">
    @if (loading()) {<dd-loading/>}
    @else if (!rows().length) {<dd-empty icon="financials" title="No payments found" text="Payments appear here as customers check out."/>}
    @else {
      <div class="tbl-wrap collapse"><table class="tbl"><thead><tr><th>Booking</th><th>Customer</th><th>Event</th><th>Method</th><th class="num">Amount</th><th>Status</th><th>Date</th></tr></thead><tbody>
        @for (p of rows(); track p.id) {<tr><td><strong>{{ p.bookingReference }}</strong></td><td>{{ p.customer || '—' }}</td><td>{{ p.eventTitle }}</td>
          <td>{{ p.method || p.provider }}</td><td class="num">{{ p.amount | money:p.currency }}@if (p.refundedAmount > 0) {<div class="sub">Refunded {{ p.refundedAmount | money:p.currency }}</div>}</td>
          <td><dd-badge [value]="p.status"/></td><td>{{ p.createdAt | date:'MMM d, y, h:mm a' }}</td></tr>}
      </tbody></table></div>
      <div class="mcards">@for (p of rows(); track p.id) {<div class="mcard"><div class="top"><strong>{{ p.bookingReference }}</strong><span>{{ p.amount | money:p.currency }}</span></div>
        <div>{{ p.customer || '—' }}</div><div class="sub">{{ p.eventTitle }} · {{ p.method || p.provider }}</div>
        <div class="row"><dd-badge [value]="p.status"/><span class="sub">{{ p.createdAt | date:'MMM d, y' }}</span></div></div>}</div>
      <dd-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="page.set($event); load()"/>
    }
  </div>`,
  styles: [PAGE_CSS],
})
export class PaymentsPanelComponent {
  private api = inject(ApiService); private toast = inject(ToastService);
  statuses = ['PENDING', 'SUCCESSFUL', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'];
  status = ''; rows = signal<PaymentRow[]>([]); page = signal(0); totalPages = signal(0); loading = signal(true); error = signal('');
  constructor() { this.load(); }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<PageDto<PaymentRow>>('/payments', { status: this.status, page: this.page(), size: 10 }).subscribe({
      next: p => { this.rows.set(p.content); this.totalPages.set(p.totalPages); this.loading.set(false); },
      error: e => { this.loading.set(false); this.error.set(errorMessage(e)); this.toast.error(errorMessage(e)); },
    });
  }
}
