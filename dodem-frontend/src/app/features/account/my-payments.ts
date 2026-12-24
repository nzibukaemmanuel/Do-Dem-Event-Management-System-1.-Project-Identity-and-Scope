import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { errorMessage } from '../../core/services/error.util';
import { PaymentRow } from '../../core/models/api.models';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { BadgeComponent, EmptyStateComponent, LoadingComponent } from '../../shared/components/ui';

@Component({
  selector: 'dd-my-payments',
  imports: [DatePipe, RouterLink, MoneyPipe, BadgeComponent, EmptyStateComponent, LoadingComponent],
  template: `
    @if (loading()) {<dd-loading/>}
    @else if (error()) {<div class="dd-card err" role="alert">{{ error() }} <button class="dd-btn dd-btn--ghost" (click)="load()">Retry</button></div>}
    @else if (!rows().length) {<dd-empty icon="financials" title="No payments yet" text="Payments for your bookings will be listed here."/>}
    @else {<div class="dd-card tw"><table><thead><tr><th>Date</th><th>Event</th><th>Booking</th><th>Method</th><th>Amount</th><th>Refunded</th><th>Status</th></tr></thead><tbody>
      @for (p of rows(); track p.id) {<tr><td>{{ p.createdAt | date:'MMM d, y · h:mm a' }}</td><td>{{ p.eventTitle }}</td>
        <td><a class="lk" [routerLink]="['/booking', p.bookingReference]">{{ p.bookingReference }}</a></td><td>{{ p.method || p.provider }}</td>
        <td>{{ p.amount | money:p.currency }}</td><td>{{ p.refundedAmount > 0 ? (p.refundedAmount | money:p.currency) : '—' }}</td><td><dd-badge [value]="p.status"/></td></tr>}
    </tbody></table></div>}`,
  styles: [`.tw{overflow-x:auto;padding:8px 16px}table{width:100%;border-collapse:collapse;min-width:720px}th,td{text-align:left;padding:12px 8px;border-bottom:1px solid var(--dd-border);white-space:nowrap}
    th{color:var(--dd-text-muted);font-size:12px;font-weight:600}tr:last-child td{border-bottom:0}.lk{color:var(--dd-primary-text);font-weight:600}.err{color:var(--dd-danger-text);display:flex;gap:12px;align-items:center;flex-wrap:wrap}`],
})
export class MyPaymentsComponent {
  private api = inject(ApiService); private toast = inject(ToastService);
  rows = signal<PaymentRow[]>([]); loading = signal(true); error = signal('');
  constructor() { this.load(); }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<PaymentRow[]>('/me/payments', { size: 100 }).subscribe({
      next: r => { this.rows.set(r); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e)); this.toast.error(this.error()); this.loading.set(false); },
    });
  }
}
