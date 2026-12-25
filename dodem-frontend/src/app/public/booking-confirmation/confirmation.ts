import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/authentication/auth.service';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { errorMessage } from '../../core/services/error.util';
import { Booking } from '../../core/models/api.models';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { IconComponent } from '../../shared/components/icon';
import { BadgeComponent, LoadingComponent } from '../../shared/components/ui';
import { TicketCardsComponent } from './ticket-cards';

@Component({
  selector: 'dd-confirmation',
  imports: [DatePipe, RouterLink, MoneyPipe, IconComponent, BadgeComponent, LoadingComponent, TicketCardsComponent],
  template: `
  <div class="page">
  @if (loading()) {<dd-loading/>}
  @else if (needEmail()) {<div class="dd-card center"><h3>Find your booking</h3><p>Enter the email used for booking {{ reference() }}.</p>
    <form (submit)="$event.preventDefault(); lookup(em.value)"><input #em type="email" required placeholder="you@example.com" aria-label="Booking email"/> <button class="dd-btn" type="submit">View booking</button></form></div>}
  @else if (error()) {<div class="dd-card center" role="alert"><h3>Booking not found</h3><p>{{ error() }}</p><a class="dd-btn" routerLink="/">Browse events</a></div>}
  @else if (b(); as bk) {
    <div class="head noprint" [class.pend]="bk.status==='PENDING'" [class.bad]="bk.status==='CANCELLED'||bk.status==='EXPIRED'||bk.status==='REFUNDED'">
      <span class="ic"><dd-icon [name]="bk.status==='CONFIRMED' ? 'check' : bk.status==='PENDING' ? 'clock' : 'alert'" [size]="30"/></span>
      <div>
        @switch (bk.status) {
          @case ('CONFIRMED') {<h1>Booking confirmed</h1><p>Thank you, {{ bk.customerName }}. Your tickets were emailed to {{ bk.customerEmail }}.</p>}
          @case ('PENDING') {<h1>Payment pending</h1><p>Your tickets are reserved{{ bk.expiresAt ? ' until ' + (bk.expiresAt | date:'shortTime') : '' }}. Complete payment to confirm them.</p>}
          @case ('EXPIRED') {<h1>Reservation expired</h1><p>This reservation was released because payment was not completed.</p>}
          @case ('REFUNDED') {<h1>Booking refunded</h1><p>This booking has been refunded.</p>}
          @default {<h1>Booking cancelled</h1><p>{{ bk.cancelReason || 'This booking was cancelled.' }}</p>}
        }
        <div class="ref">Reference <strong>{{ bk.reference }}</strong> <dd-badge [value]="bk.status"/> <dd-badge [value]="bk.paymentStatus"/></div>
      </div>
    </div>
    <div class="acts noprint">
      @if (bk.status==='CONFIRMED') {
        <button class="dd-btn" type="button" (click)="download()"><dd-icon name="download" [size]="16"/> Download tickets (PDF)</button>
        <button class="dd-btn dd-btn--ghost" type="button" (click)="print()"><dd-icon name="print" [size]="16"/> Print</button>
      }
      @if (bk.status==='PENDING') {<a class="dd-btn" [routerLink]="['/checkout', bk.eventId]">Continue to payment</a>}
      @if (auth.isLoggedIn()) {<a class="dd-btn dd-btn--ghost" routerLink="/account/bookings">My tickets</a>}
      <a class="dd-btn dd-btn--ghost" routerLink="/">Browse more events</a>
    </div>
    <section class="dd-card noprint"><h2>{{ bk.eventTitle }}</h2>
      <p class="m"><dd-icon name="calendar" [size]="16"/> {{ bk.eventStart | date:'EEEE, MMM d, y · h:mm a' }}</p>
      @if (bk.eventLocation) {<p class="m"><dd-icon name="pin" [size]="16"/> {{ bk.eventLocation }}</p>}
      <div class="tw"><table><thead><tr><th>Ticket</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>
        @for (i of bk.items; track i.ticketTypeId) {<tr><td>{{ i.ticketTypeName }}</td><td>{{ i.quantity }}</td><td>{{ i.unitPrice | money:bk.currency }}</td><td>{{ i.lineTotal | money:bk.currency }}</td></tr>}</tbody></table></div>
      <div class="tot"><div><span>Subtotal</span><span>{{ bk.subtotal | money:bk.currency }}</span></div>
        @if (bk.fees > 0) {<div><span>Fees</span><span>{{ bk.fees | money:bk.currency }}</span></div>}
        @if (bk.refundedAmount > 0) {<div><span>Refunded</span><span>-{{ bk.refundedAmount | money:bk.currency }}</span></div>}
        <div class="g"><span>Total</span><span>{{ bk.totalAmount | money:bk.currency }}</span></div></div>
    </section>
    @if (bk.status==='CONFIRMED' && bk.tickets.length) {<section class="printable"><h2 class="noprint">Your tickets</h2><dd-ticket-cards [tickets]="bk.tickets"/></section>}
  }
  </div>`,
  styles: [`
    .page{max-width:900px;margin:0 auto;padding:24px 20px;display:grid;gap:18px}.center{text-align:center;display:flex;flex-direction:column;gap:12px;align-items:center}
    .center input{border:1px solid var(--dd-border);border-radius:10px;padding:10px 12px;min-height:42px;font:inherit;margin-right:6px;max-width:100%}
    .head{display:flex;gap:18px;align-items:center;background:linear-gradient(135deg,var(--dd-success),#2c8a5c);color:#fff;border-radius:var(--dd-radius);padding:24px}
    .head.pend{background:linear-gradient(135deg,#d99a1f,#b9801a)}.head.bad{background:linear-gradient(135deg,#e65b5b,#b84343)}
    .ic{width:58px;height:58px;border-radius:50%;background:rgba(255,255,255,.2);display:grid;place-items:center;flex:none}h1{font-size:24px}.head p{margin:4px 0 10px;opacity:.95}
    .ref{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.acts{display:flex;gap:10px;flex-wrap:wrap}.acts .dd-btn{display:inline-flex;gap:8px;align-items:center;justify-content:center}
    h2{font-size:18px;margin-bottom:10px}.m{display:flex;gap:8px;align-items:center;color:var(--dd-text-muted);margin:4px 0}
    .tw{overflow-x:auto;margin-top:12px}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid var(--dd-border);white-space:nowrap}th{color:var(--dd-text-muted);font-size:12px}
    .tot{margin-left:auto;max-width:280px;margin-top:12px;display:grid;gap:6px}.tot>div{display:flex;justify-content:space-between}.g{font-weight:700;font-size:17px}
    @media(max-width:560px){.head{flex-direction:column;text-align:center}.ref{justify-content:center}.acts .dd-btn{flex:1 1 100%}}
    @media print{.noprint{display:none!important}.page{padding:0;max-width:none}}`],
})
export class ConfirmationComponent {
  reference = input.required<string>();
  email = input<string>();
  auth = inject(AuthService); private api = inject(ApiService); private toast = inject(ToastService);
  b = signal<Booking | null>(null); loading = signal(true); error = signal(''); needEmail = signal(false);
  private resolved = computed(() => this.email() || this.auth.user()?.email || '');

  constructor() {
    effect(() => { const e = this.resolved(); if (e) this.fetch(e); else { this.loading.set(false); this.needEmail.set(true); } });
  }
  lookup(email: string) { if (email.trim()) { this.needEmail.set(false); this.fetch(email.trim()); } }
  private fetch(email: string) {
    this.loading.set(true); this.error.set('');
    this.api.get<Booking>(`/public/bookings/${encodeURIComponent(this.reference())}`, { email }).subscribe({
      next: r => { this.b.set(r); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e, 'We could not find a booking with those details.')); this.loading.set(false); this.toast.error(this.error()); },
    });
  }
  download() { const b = this.b(); if (b) this.api.download(`/public/bookings/${b.reference}/tickets.pdf`, { email: b.customerEmail }, `tickets-${b.reference}.pdf`); }
  print() {
    const st = document.createElement('style');
    st.textContent = '@media print{header,footer{display:none!important}body{background:var(--dd-surface)}}';
    document.head.appendChild(st);
    window.addEventListener('afterprint', () => st.remove(), { once: true });
    window.print();
  }
}
