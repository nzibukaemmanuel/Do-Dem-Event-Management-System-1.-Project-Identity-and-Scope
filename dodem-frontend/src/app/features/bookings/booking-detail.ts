import { AuthService } from '../../core/authentication/auth.service';
import { ACCESS } from '../../core/models/roles';
import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Booking } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { BadgeComponent, LoadingComponent, ModalComponent } from '../../shared/components/ui';
import { MoneyPipe } from '../../shared/pipes/money.pipe';

/** Booking detail modal with cancel and refund actions. */
@Component({
  selector: 'dd-booking-detail',
  imports: [DatePipe, FormsModule, ModalComponent, BadgeComponent, LoadingComponent, MoneyPipe],
  template: `
  <dd-modal [open]="id() !== null" title="Booking details" [width]="720" (closed)="closed.emit()">
    @if (loading()) { <dd-loading/> }
    @else if (error()) { <div class="err-box">{{ error() }}</div> }
    @else if (b(); as b) {
      <div class="head">
        <div><div class="sub">Reference</div><strong class="ref">{{ b.reference }}</strong></div>
        <div class="row"><dd-badge [value]="b.status"/><dd-badge [value]="b.paymentStatus"/></div>
      </div>
      <div class="grid">
        <div><div class="sub">Customer</div><strong>{{ b.customerName }}</strong><div>{{ b.customerEmail }}</div>@if (b.customerPhone) {<div>{{ b.customerPhone }}</div>}</div>
        <div><div class="sub">Event</div><strong>{{ b.eventTitle }}</strong><div>{{ b.eventStart | date:'medium' }}</div>@if (b.eventLocation) {<div>{{ b.eventLocation }}</div>}</div>
        <div><div class="sub">Booked on</div>{{ b.createdAt | date:'medium' }}</div>
        <div><div class="sub">Total</div><strong>{{ b.totalAmount | money:b.currency }}</strong>
          @if (b.refundedAmount > 0) {<div class="rf">Refunded {{ b.refundedAmount | money:b.currency }}</div>}</div>
      </div>
      @if (b.cancelReason) { <p class="note"><strong>Cancel reason:</strong> {{ b.cancelReason }}</p> }
      <h4>Items</h4>
      <div class="tbl-wrap"><table class="tbl" style="min-width:420px"><thead><tr><th>Ticket type</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Total</th></tr></thead><tbody>
        @for (i of b.items; track i.ticketTypeId) {<tr><td>{{ i.ticketTypeName }}</td><td class="num">{{ i.quantity }}</td><td class="num">{{ i.unitPrice | money:b.currency }}</td><td class="num">{{ i.lineTotal | money:b.currency }}</td></tr>}
        <tr><td colspan="3" class="num sub">Fees</td><td class="num">{{ b.fees | money:b.currency }}</td></tr>
      </tbody></table></div>
      <h4>Tickets ({{ b.tickets.length }})</h4>
      @if (b.tickets.length) {
      <div class="tbl-wrap"><table class="tbl" style="min-width:420px"><thead><tr><th>Attendee</th><th>Type</th><th>Code</th><th>Status</th></tr></thead><tbody>
        @for (t of b.tickets; track t.id) {<tr><td>{{ t.attendeeName }}</td><td>{{ t.ticketTypeName }}</td><td><code>{{ t.code }}</code></td><td><dd-badge [value]="t.status"/></td></tr>}
      </tbody></table></div>} @else { <p class="muted">No tickets issued for this booking.</p> }

      @if (mode() === 'cancel') {
        <div class="panel"><div class="fld"><label for="cr">Reason (optional)</label><input id="cr" maxlength="255" [(ngModel)]="reason" placeholder="Why is this booking cancelled?"/></div>
          <div class="row end"><button class="btn plain" (click)="mode.set(null)">Back</button><button class="btn danger" [disabled]="busy()" (click)="cancel(b)">Confirm cancellation</button></div></div>
      } @else if (mode() === 'refund') {
        <div class="panel">
          <div class="row"><label class="radio"><input type="radio" name="rt" [checked]="full" (change)="full=true"/> Full refund ({{ refundable(b) | money:b.currency }})</label>
            <label class="radio"><input type="radio" name="rt" [checked]="!full" (change)="full=false"/> Partial</label></div>
          @if (!full) {<div class="fld"><label for="ra">Amount</label><input id="ra" type="number" min="0.01" step="0.01" [max]="refundable(b)" [(ngModel)]="amount"/>
            @if (amountInvalid(b)) {<span class="err">Enter an amount between 0.01 and {{ refundable(b) | money:b.currency }}.</span>}</div>}
          <div class="fld"><label for="rr">Reason (optional)</label><input id="rr" maxlength="255" [(ngModel)]="reason"/></div>
          <div class="row end"><button class="btn plain" (click)="mode.set(null)">Back</button>
            <button class="btn" [disabled]="busy() || (!full && amountInvalid(b))" (click)="refund(b)">Issue refund</button></div></div>
      } @else {
        <div class="row end acts">
          @if (canRefund(b)) {<button class="btn ghost" (click)="startRefund()">Refund</button>}
          @if (mayCancel(b)) {<button class="btn danger" (click)="startCancel()">Cancel booking</button>}
        </div>
      }
    }
  </dd-modal>`,
  styles: [PAGE_CSS, `.head{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:14px}.ref{font-size:18px}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;margin-bottom:14px}.rf{color:var(--dd-danger-text);font-size:12px}
    h4{margin:16px 0 8px}.note{background:var(--dd-warning-soft);border-radius:10px;padding:10px 14px}.panel{background:#f7f7f9;border-radius:12px;padding:14px;margin-top:16px;display:flex;flex-direction:column;gap:12px}
    .end{justify-content:flex-end}.acts{margin-top:18px}.radio{display:flex;gap:6px;align-items:center;min-height:40px}code{font-size:12px}`],
})
export class BookingDetailComponent {
  private api = inject(ApiService); private toast = inject(ToastService); private confirm = inject(ConfirmService);
  id = input<number | null>(null);
  closed = output<void>(); changed = output<void>();
  b = signal<Booking | null>(null); loading = signal(false); error = signal(''); busy = signal(false);
  mode = signal<'cancel' | 'refund' | null>(null);
  reason = ''; full = true; amount: number | null = null;

  constructor() {
    effect(() => {
      const id = this.id();
      this.mode.set(null);
      if (id === null) { this.b.set(null); return; }
      this.load(id);
    });
  }
  private load(id: number) {
    this.loading.set(true); this.error.set('');
    this.api.get<Booking>('/bookings/' + id).subscribe({
      next: b => { this.b.set(b); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e)); this.loading.set(false); },
    });
  }
  private auth = inject(AuthService);
  mayCancel(b: Booking) {
    const paid = b.paymentStatus === 'SUCCESSFUL' || b.paymentStatus === 'PARTIALLY_REFUNDED';
    return b.cancellable && this.auth.hasRole(...ACCESS.bookingCancel) && !(paid && this.auth.role() === 'SUPPORT');
  }
  canRefund(b: Booking) { return this.auth.hasRole(...ACCESS.money) && (b.paymentStatus === 'SUCCESSFUL' || b.paymentStatus === 'PARTIALLY_REFUNDED') && this.refundable(b) > 0; }
  refundable(b: Booking) { return Math.max(0, Math.round((b.totalAmount - b.refundedAmount) * 100) / 100); }
  amountInvalid(b: Booking) { return !this.amount || this.amount < 0.01 || this.amount > this.refundable(b); }
  startCancel() { this.reason = ''; this.mode.set('cancel'); }
  startRefund() { this.reason = ''; this.full = true; this.amount = null; this.mode.set('refund'); }

  async cancel(b: Booking) {
    const ok = await this.confirm.ask({ title: 'Cancel booking?', message: `Booking ${b.reference} and its tickets will be cancelled.`, confirmText: 'Cancel booking', danger: true });
    if (!ok) return;
    this.busy.set(true);
    this.api.post<Booking>(`/bookings/${b.id}/cancel`, { reason: this.reason.trim() || null }).subscribe({
      next: nb => { this.b.set(nb); this.mode.set(null); this.busy.set(false); this.toast.success('Booking cancelled.'); this.changed.emit(); },
      error: e => { this.busy.set(false); this.toast.error(errorMessage(e)); },
    });
  }
  refund(b: Booking) {
    this.busy.set(true);
    const body = { amount: this.full ? null : this.amount, reason: this.reason.trim() || null };
    this.api.post<Booking>(`/bookings/${b.id}/refund`, body).subscribe({
      next: nb => { this.b.set(nb); this.mode.set(null); this.busy.set(false); this.toast.success('Refund issued.'); this.changed.emit(); },
      error: e => { this.busy.set(false); this.toast.error(errorMessage(e)); },
    });
  }
}
