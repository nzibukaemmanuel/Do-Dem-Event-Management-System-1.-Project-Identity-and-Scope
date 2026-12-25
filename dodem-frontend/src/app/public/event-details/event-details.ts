import { DatePipe } from '@angular/common';
import { ZonedDatePipe } from '../../shared/pipes/zoned-date.pipe';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { errorMessage } from '../../core/services/error.util';
import { EventDto, TicketType } from '../../core/models/api.models';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { IconComponent } from '../../shared/components/icon';
import { LoadingComponent } from '../../shared/components/ui';

interface RatingSummary { average: number; count: number; latest: { id: number; customerName: string; rating: number; comment?: string; createdAt: string }[]; }

@Component({
  selector: 'dd-event-details',
  imports: [ZonedDatePipe, DatePipe, RouterLink, MoneyPipe, IconComponent, LoadingComponent],
  template: `
  @if (loading()) {<dd-loading/>}
  @else if (error()) {<div class="page"><div class="dd-card err" role="alert"><h3>Event unavailable</h3><p>{{ error() }}</p><a class="dd-btn" routerLink="/">Browse events</a></div></div>}
  @else if (event(); as e) {
    <div class="banner" [style.background-image]="e.bannerUrl ? 'url(' + e.bannerUrl + ')' : 'none'" role="img" [attr.aria-label]="e.title"></div>
    <div class="page grid">
      <div class="main">
        <div class="dd-card">
          <span class="cat">{{ e.categoryName }}</span>
          @if (e.lifecycle==='CANCELLED') {<span class="tag bad">Cancelled</span>} @else if (e.lifecycle==='COMPLETED') {<span class="tag">Ended</span>} @else if (e.lifecycle==='ONGOING') {<span class="tag ok">Happening now</span>}
          <h1>{{ e.title }}</h1>
          <ul class="meta">
            <li><dd-icon name="calendar" [size]="18"/><span>{{ e.startAt | zdate:'EEEE, MMM d, y':e.timezone }}<br><small>{{ e.startAt | zdate:'h:mm a':e.timezone }} – {{ e.endAt | zdate:'h:mm a z':e.timezone }}</small></span></li>
            <li><dd-icon name="pin" [size]="18"/><span>{{ e.venueName || e.location || 'Location to be announced' }}@if (e.venueName && e.location) {<br><small>{{ e.location }}</small>}</span></li>
            <li><dd-icon name="user" [size]="18"/><span>Organized by {{ e.organizerName }}</span></li>
            @if (rating() && rating()!.count) {<li><dd-icon name="star" [size]="18"/><span><strong>{{ rating()!.average }}</strong> / 5 <small>({{ rating()!.count }} review{{ rating()!.count===1?'':'s' }})</small></span></li>}
          </ul>
        </div>
        @if (e.description) {<div class="dd-card"><h2>About this event</h2><p class="pre">{{ e.description }}</p></div>}
        @if (e.images?.length) {<div class="dd-card"><h2>Gallery</h2><div class="gal">@for (img of e.images; track img) {<a [href]="img" target="_blank" rel="noopener"><img [src]="img" alt="Event photo" loading="lazy"/></a>}</div></div>}
        @if (e.cancellationPolicy) {<div class="dd-card"><h2>Cancellation policy</h2><p class="pre">{{ e.cancellationPolicy }}</p></div>}
        @if (rating() && rating()!.latest.length) {<div class="dd-card"><h2>What attendees say</h2>
          @for (f of rating()!.latest; track f.id) {<div class="rev"><div class="stars" [attr.aria-label]="f.rating + ' out of 5'">{{ '★'.repeat(f.rating) }}<span>{{ '★'.repeat(5 - f.rating) }}</span></div><p>{{ f.comment }}</p><small>{{ f.customerName }} · {{ f.createdAt | date:'mediumDate' }}</small></div>}</div>}
      </div>

      <aside class="side"><div class="dd-card panel">
        <h2>Tickets</h2>
        @if (closedReason(); as why) {<div class="notice" role="status">{{ why }}</div>}
        @for (t of types(); track t.id) {
          <div class="tt" [class.off]="!canBuy(t)">
            <div class="tinfo"><strong>{{ t.name }}</strong>@if (t.description) {<small>{{ t.description }}</small>}
              <span class="price">{{ t.price === 0 ? 'Free' : (t.price | money:currency()) }}</span>
              @if (t.available <= 0) {<span class="st bad">Sold out</span>} @else if (!t.onSale) {<span class="st">Not on sale</span>} @else if (t.available <= 10) {<span class="st warn">Only {{ t.available }} left</span>}
            </div>
            @if (canBuy(t)) {<div class="step" role="group" [attr.aria-label]="'Quantity for ' + t.name">
              <button type="button" (click)="change(t, -1)" [disabled]="qty(t)===0" aria-label="Decrease quantity">−</button><output>{{ qty(t) }}</output>
              <button type="button" (click)="change(t, 1)" [disabled]="qty(t)>=limit(t)" aria-label="Increase quantity">+</button></div>}
          </div>
        } @empty {<p class="muted">No tickets have been published for this event yet.</p>}
        @if (count() > 0) {
          <div class="sum"><div><span>{{ count() }} ticket{{ count()===1?'':'s' }}</span><span>{{ subtotal() | money:currency() }}</span></div>
            <div class="total"><span>Total</span><span>{{ subtotal() | money:currency() }}</span></div>
            <small>Any service fees are calculated at checkout. The final price is confirmed by the server.</small></div>
        }
        <button class="dd-btn full" type="button" [disabled]="count()===0 || !!closedReason()" (click)="book()">{{ count()===0 ? 'Select tickets' : 'Book tickets' }}</button>
      </div></aside>
    </div>
  }`,
  styles: [`
    .banner{height:clamp(180px,32vw,360px);background:linear-gradient(135deg,var(--dd-primary),var(--dd-navy)) center/cover}
    .page{max-width:1180px;margin:0 auto;padding:20px}.grid{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:24px;align-items:start;margin-top:-40px;position:relative}
    .main{display:flex;flex-direction:column;gap:18px}.err{text-align:center;display:flex;flex-direction:column;gap:12px;align-items:center;margin-top:40px}
    .cat{background:var(--dd-primary-soft);color:var(--dd-primary-text);border-radius:8px;padding:3px 10px;font-size:12px;font-weight:600}
    .tag{margin-left:8px;border-radius:8px;padding:3px 10px;font-size:12px;font-weight:600;background:var(--dd-track)}.tag.bad{background:var(--dd-danger-soft);color:var(--dd-danger-text)}.tag.ok{background:var(--dd-success-soft);color:var(--dd-success-text)}
    h1{font-size:clamp(24px,4vw,32px);margin:12px 0 16px}h2{font-size:18px;margin-bottom:12px}
    .meta{list-style:none;margin:0;padding:0;display:grid;gap:14px}.meta li{display:flex;gap:12px;align-items:flex-start}.meta dd-icon{color:var(--dd-primary-text);margin-top:2px}small{color:var(--dd-text-muted)}
    .pre{white-space:pre-line;margin:0;line-height:1.6}.gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.gal img{width:100%;height:110px;object-fit:cover;border-radius:10px}
    .rev{padding:10px 0;border-top:1px solid var(--dd-border)}.rev p{margin:4px 0}.stars{color:#f2b84b;letter-spacing:2px}.stars span{color:var(--dd-border)}
    .panel{position:sticky;top:80px}.tt{display:flex;justify-content:space-between;gap:12px;padding:14px 0;border-top:1px solid var(--dd-border)}.tt.off{opacity:.65}
    .tinfo{display:flex;flex-direction:column;gap:3px;min-width:0}.price{font-weight:700;color:var(--dd-primary-text)}
    .st{font-size:12px;font-weight:600;color:var(--dd-text-muted)}.st.bad{color:var(--dd-danger-text)}.st.warn{color:#7d5509}
    .step{display:flex;align-items:center;gap:6px;align-self:center}.step button{width:40px;height:40px;border-radius:50%;border:1px solid var(--dd-border);background:var(--dd-surface);font-size:20px;line-height:1}
    .step button:disabled{opacity:.4;cursor:default}.step output{min-width:24px;text-align:center;font-weight:600}
    .sum{border-top:1px solid var(--dd-border);padding-top:12px;margin-bottom:14px;display:grid;gap:6px}.sum>div{display:flex;justify-content:space-between}.total{font-weight:700;font-size:17px}
    .full{width:100%;margin-top:8px}.dd-btn:disabled{opacity:.5;cursor:not-allowed}.muted{color:var(--dd-text-muted)}
    .notice{background:var(--dd-warning-soft);color:#8a6212;border-radius:10px;padding:10px 12px;margin-bottom:10px;font-weight:500}
    @media(max-width:900px){.grid{grid-template-columns:1fr;margin-top:-20px}.panel{position:static}.side{order:-1}}`],
})
export class EventDetailsComponent {
  id = input.required<string>();
  private api = inject(ApiService); private router = inject(Router); private toast = inject(ToastService);
  event = signal<EventDto | null>(null); rating = signal<RatingSummary | null>(null); currency = signal('USD');
  loading = signal(true); error = signal(''); sel = signal<Record<number, number>>({});

  types = computed(() => this.event()?.ticketTypes?.filter(t => t.active !== false) ?? []);
  count = computed(() => Object.values(this.sel()).reduce((a, b) => a + b, 0));
  subtotal = computed(() => this.types().reduce((s, t) => s + t.price * (this.sel()[t.id] ?? 0), 0));
  closedReason = computed(() => {
    const e = this.event(); if (!e) return '';
    if (e.lifecycle === 'CANCELLED' || e.status === 'CANCELLED') return 'This event has been cancelled. Tickets are no longer available.';
    if (e.lifecycle === 'COMPLETED') return 'This event has ended.';
    if (!e.salesOpen) return 'Ticket sales are currently closed for this event.';
    return '';
  });

  constructor() {
    effect(() => {
      const id = this.id();
      this.loading.set(true); this.error.set(''); this.sel.set({});
      this.api.get<EventDto>(`/public/events/${id}`).subscribe({
        next: e => { this.event.set(e); this.currency.set(e.currency || this.currency()); this.loading.set(false); },
        error: err => { this.error.set(err?.status === 404 ? 'This event could not be found or is no longer published.' : errorMessage(err)); this.loading.set(false); },
      });
      this.api.get<RatingSummary>(`/public/events/${id}/feedback`).subscribe({ next: r => this.rating.set(r), error: () => this.rating.set(null) });
    });
  }

  canBuy(t: TicketType) { return !this.closedReason() && t.onSale && t.available > 0; }
  limit(t: TicketType) { return Math.max(0, Math.min(t.maxPerBooking, t.available)); }
  qty(t: TicketType) { return this.sel()[t.id] ?? 0; }
  change(t: TicketType, d: number) {
    const n = Math.min(this.limit(t), Math.max(0, this.qty(t) + d));
    this.sel.update(s => ({ ...s, [t.id]: n }));
  }
  book() {
    const t = Object.entries(this.sel()).filter(([, q]) => q > 0).map(([k, q]) => `${k}:${q}`).join(',');
    if (!t) { this.toast.info('Select at least one ticket.'); return; }
    this.router.navigate(['/checkout', this.id()], { queryParams: { t } });
  }
}
