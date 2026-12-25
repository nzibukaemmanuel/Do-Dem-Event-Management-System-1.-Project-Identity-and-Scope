import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { ToastService } from '../../core/services/toast.service';
import { errorMessage } from '../../core/services/error.util';
import { Booking } from '../../core/models/api.models';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { IconComponent } from '../../shared/components/icon';
import { BadgeComponent, LoadingComponent } from '../../shared/components/ui';
import { TicketCardsComponent } from '../../public/booking-confirmation/ticket-cards';

@Component({
  selector: 'dd-my-booking-detail',
  imports: [DatePipe, RouterLink, MoneyPipe, IconComponent, BadgeComponent, LoadingComponent, TicketCardsComponent],
  template: `
  <a class="back noprint" routerLink="/account/bookings">&larr; All bookings</a>
  @if (loading()) {<dd-loading/>}
  @else if (error()) {<div class="dd-card err" role="alert">{{ error() }} <a class="dd-btn dd-btn--ghost" routerLink="/account/bookings">Back</a></div>}
  @else if (b(); as bk) {
    <section class="dd-card noprint">
      <div class="top"><div><h2>{{ bk.eventTitle }}</h2><p class="m"><dd-icon name="calendar" [size]="16"/> {{ bk.eventStart | date:'EEEE, MMM d, y · h:mm a' }}</p>
        @if (bk.eventLocation) {<p class="m"><dd-icon name="pin" [size]="16"/> {{ bk.eventLocation }}</p>}
        <p class="m">Reference <strong>{{ bk.reference }}</strong> · booked {{ bk.createdAt | date:'mediumDate' }}</p></div>
        <div class="bd"><dd-badge [value]="bk.status"/><dd-badge [value]="bk.paymentStatus"/></div></div>
      @if (bk.cancelReason) {<p class="note">{{ bk.cancelReason }}</p>}
      <div class="tw"><table><thead><tr><th>Ticket</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>
        @for (i of bk.items; track i.ticketTypeId) {<tr><td>{{ i.ticketTypeName }}</td><td>{{ i.quantity }}</td><td>{{ i.unitPrice | money:bk.currency }}</td><td>{{ i.lineTotal | money:bk.currency }}</td></tr>}</tbody></table></div>
      <div class="tot"><div><span>Subtotal</span><span>{{ bk.subtotal | money:bk.currency }}</span></div>
        @if (bk.fees > 0) {<div><span>Fees</span><span>{{ bk.fees | money:bk.currency }}</span></div>}
        @if (bk.refundedAmount > 0) {<div><span>Refunded</span><span>-{{ bk.refundedAmount | money:bk.currency }}</span></div>}
        <div class="g"><span>Total</span><span>{{ bk.totalAmount | money:bk.currency }}</span></div></div>
      <div class="acts">
        @if (bk.status==='CONFIRMED') {
          <button class="dd-btn" (click)="tickets()"><dd-icon name="download" [size]="16"/> Tickets (PDF)</button>
          <button class="dd-btn dd-btn--ghost" (click)="print()"><dd-icon name="print" [size]="16"/> Print</button>}
        @if (paid()) {<button class="dd-btn dd-btn--ghost" (click)="invoice()"><dd-icon name="invoices" [size]="16"/> Invoice</button>}
        @if (bk.status==='PENDING') {<a class="dd-btn" [routerLink]="['/checkout', bk.eventId]">Continue to payment</a>}
        @if (feedbackOk()) {<a class="dd-btn dd-btn--ghost" routerLink="/account/feedback"><dd-icon name="feedback" [size]="16"/> Leave feedback</a>}
        @if (bk.cancellable) {<button class="dd-btn danger" [disabled]="busy()" (click)="cancel()">Cancel booking</button>}
      </div>
    </section>
    @if (bk.status==='CONFIRMED' && bk.tickets.length) {<section class="tk"><h2 class="noprint">Tickets</h2><dd-ticket-cards [tickets]="bk.tickets"/></section>}
  }`,
  styles: [`.back{display:inline-block;color:var(--dd-text-muted);margin-bottom:12px;min-height:32px}.top{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}.bd{display:flex;gap:6px;align-items:flex-start}
    h2{font-size:20px;margin-bottom:8px}.m{display:flex;gap:8px;align-items:center;color:var(--dd-text-muted);margin:4px 0}.note{background:var(--dd-danger-soft);color:var(--dd-danger-text);padding:10px 14px;border-radius:10px}
    .tw{overflow-x:auto;margin-top:14px}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid var(--dd-border);white-space:nowrap}th{color:var(--dd-text-muted);font-size:12px}
    .tot{margin-left:auto;max-width:280px;margin-top:12px;display:grid;gap:6px}.tot>div{display:flex;justify-content:space-between}.g{font-weight:700;font-size:17px}
    .acts{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}.acts .dd-btn{display:inline-flex;gap:8px;align-items:center}.dd-btn.danger{background:var(--dd-danger)}.dd-btn:disabled{opacity:.5}
    .tk{margin-top:18px}.tk h2{margin-bottom:12px}.err{color:var(--dd-danger-text);display:flex;gap:12px;align-items:center;flex-wrap:wrap}
    @media print{.noprint{display:none!important}}`],
})
export class MyBookingDetailComponent {
  id = input.required<string>();
  private api = inject(ApiService); private toast = inject(ToastService); private confirm = inject(ConfirmService);
  b = signal<Booking | null>(null); loading = signal(true); error = signal(''); busy = signal(false);
  private eligibleIds = signal<number[]>([]);

  constructor() {
    effect(() => this.load(this.id()));
    this.api.get<{ eventId: number }[]>('/me/feedback/eligible').subscribe({ next: r => this.eligibleIds.set(r.map(x => x.eventId)), error: () => undefined });
  }
  paid = () => { const b = this.b(); return !!b && ['SUCCESSFUL', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(b.paymentStatus); };
  feedbackOk = () => { const b = this.b(); return !!b && this.eligibleIds().includes(b.eventId); };

  private load(id: string) {
    this.loading.set(true); this.error.set('');
    this.api.get<Booking>(`/me/bookings/${id}`).subscribe({
      next: r => { this.b.set(r); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e, 'Booking not found.')); this.loading.set(false); },
    });
  }
  tickets() { const b = this.b(); if (b) this.api.download(`/me/bookings/${b.id}/tickets.pdf`, undefined, `tickets-${b.reference}.pdf`); }
  invoice() { const b = this.b(); if (b) this.api.download(`/me/bookings/${b.id}/invoice.pdf`, undefined, `invoice-${b.reference}.pdf`); }
  print() {
    const st = document.createElement('style');
    st.textContent = '@media print{header,footer,.tabs,h1{display:none!important}body{background:var(--dd-surface)}}';
    document.head.appendChild(st);
    window.addEventListener('afterprint', () => st.remove(), { once: true });
    window.print();
  }

  async cancel() {
    const b = this.b(); if (!b) return;
    const ok = await this.confirm.ask({
      title: 'Cancel this booking?', danger: true, confirmText: 'Cancel booking',
      message: b.cancellationPolicy ? `Cancellation policy: ${b.cancellationPolicy}` : 'Your tickets will be cancelled. Refunds follow the event organizer\'s policy.',
    });
    if (!ok) return;
    this.busy.set(true);
    this.api.post<Booking>(`/me/bookings/${b.id}/cancel`, {}).subscribe({
      next: r => { this.b.set(r); this.busy.set(false); this.toast.success('Booking cancelled.'); },
      error: e => { this.busy.set(false); this.toast.error(errorMessage(e)); },
    });
  }
}
