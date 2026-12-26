import { AuthService } from '../../core/authentication/auth.service';
import { ACCESS } from '../../core/models/roles';
import { DatePipe } from '@angular/common';
import { ZonedDatePipe } from '../../shared/pipes/zoned-date.pipe';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { EventDto, Role, TicketType } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon';
import { BadgeComponent, LoadingComponent } from '../../shared/components/ui';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { TicketTypesComponent } from '../tickets/ticket-types';
import { CancelEventModalComponent } from './cancel-event-modal';
import { ActivitiesComponent } from './event-activities';
import { EventAttendeesComponent } from './event-attendees';
import { EventRecordsComponent } from './event-records';
import { EventActions, PublicConfig } from './event-helpers';
import { EventStaffComponent } from './event-staff';

type Tab = 'overview' | 'tickets' | 'attendees' | 'staff' | 'schedule' | 'bookings' | 'feedback' | 'gallery';

const TAB_ACCESS: Partial<Record<Tab, Role[]>> = { attendees: ACCESS.attendees, bookings: ACCESS.bookingView, feedback: ACCESS.promotion, gallery: ACCESS.promotion };

@Component({
  selector: 'dd-event-detail',
  imports: [ZonedDatePipe, RouterLink, DatePipe, MoneyPipe, BadgeComponent, LoadingComponent, IconComponent, TicketTypesComponent, ActivitiesComponent,
    EventAttendeesComponent, EventRecordsComponent, EventStaffComponent, CancelEventModalComponent],
  template: `
  @if (loading()) {<dd-loading/>}
  @else if (error()) {<div class="dd-card err" role="alert">{{ error() }} <button class="dd-btn dd-btn--ghost" (click)="load()">Retry</button> <a class="dd-btn dd-btn--ghost" routerLink="/app/events">Back to events</a></div>}
  @else if (ev(); as e) {
    <section class="hero dd-card">
      <div class="banner" [style.background-image]="e.bannerUrl ? 'url(' + e.bannerUrl + ')' : 'none'" role="img" [attr.aria-label]="e.title + ' banner'"></div>
      <div class="hd">
        <div class="tt"><a class="back" routerLink="/app/events"><dd-icon name="chevronLeft" [size]="14"/> All events</a>
          <h2>{{ e.title }} <dd-badge [value]="e.lifecycle"/></h2>
          <p class="m"><dd-icon name="calendar" [size]="14"/> {{ e.startAt | zdate:'EEE, MMM d, y · h:mm a':e.timezone }} - {{ e.endAt | zdate:'h:mm a':e.timezone }}</p>
          @if (e.location) {<p class="m"><dd-icon name="pin" [size]="14"/> {{ e.location }}</p>}</div>
        <div class="acts">
          @if (can.manage) {<a class="dd-btn dd-btn--ghost" [routerLink]="['/app/events', e.id, 'edit']">Edit</a>}
          @if (can.feature) {<button class="dd-btn dd-btn--ghost" (click)="feature()" [disabled]="busy()">{{ e.featured ? 'Remove from featured' : 'Feature' }}</button>}
          @if (can.manage && e.status === 'DRAFT') {<button class="dd-btn" (click)="publish()" [disabled]="busy()">Publish</button>}
          @if (can.manage && e.status === 'PUBLISHED' && e.lifecycle === 'UPCOMING') {<button class="dd-btn dd-btn--ghost" (click)="unpublish()" [disabled]="busy()">Unpublish</button>}
          @if (can.own) {<button class="dd-btn dd-btn--ghost" (click)="duplicate()" [disabled]="busy()">Duplicate</button>}
          @if (can.own && e.lifecycle !== 'CANCELLED' && e.lifecycle !== 'COMPLETED') {<button class="dd-btn dd-btn--ghost warn" (click)="cancelOpen.set(true)" [disabled]="busy()">Cancel event</button>}
          @if (can.own && e.ticketsSold === 0) {<button class="dd-btn dd-btn--ghost warn" (click)="remove()" [disabled]="busy()">Delete</button>}
        </div>
      </div>
      <div class="stats">
        <div><span>Tickets sold</span><strong>{{ e.ticketsSold }} / {{ e.capacity }}</strong>
          <div class="pb"><i [style.width.%]="pct()"></i></div></div>
        <div><span>Available</span><strong>{{ e.ticketsAvailable }}</strong></div>
        <div><span>Revenue</span><strong>{{ revenue() | money:currency() }}</strong></div>
        <div><span>Category</span><strong>{{ e.categoryName }}</strong></div>
      </div>
    </section>

    <nav class="tabs" role="tablist" aria-label="Event sections">
      @for (t of tabs; track t.id) {<button role="tab" [attr.aria-selected]="tab()===t.id" [class.on]="tab()===t.id" (click)="tab.set(t.id)">{{ t.label }}</button>}
    </nav>

    <section class="dd-card panel" role="tabpanel">
      @switch (tab()) {
        @case ('overview') {
          <div class="ov">
            <div><h3>About this event</h3><p class="desc">{{ e.description || 'No description provided.' }}</p>
              @if (e.cancellationPolicy) {<h3>Cancellation policy</h3><p class="desc">{{ e.cancellationPolicy }}</p>}</div>
            <dl>
              <div><dt>Status</dt><dd><dd-badge [value]="e.status"/></dd></div>
              <div><dt>Venue</dt><dd>{{ e.venueName || 'Not set' }}</dd></div>
              <div><dt>Location</dt><dd>{{ e.location || 'Not set' }}</dd></div>
              <div><dt>Starts</dt><dd>{{ e.startAt | zdate:'MMM d, y · h:mm a':e.timezone }}</dd></div>
              <div><dt>Ends</dt><dd>{{ e.endAt | zdate:'MMM d, y · h:mm a':e.timezone }}</dd></div>
              <div><dt>Ticket sales</dt><dd>{{ e.salesStartAt ? (e.salesStartAt | date:'MMM d, y h:mm a') : 'Immediately' }} to {{ e.salesEndAt ? (e.salesEndAt | date:'MMM d, y h:mm a') : 'event start' }}</dd></div>
              <div><dt>Featured</dt><dd>{{ e.featured ? 'Yes' : 'No' }}</dd></div>
              <div><dt>Organizer</dt><dd>{{ e.organizerName }}</dd></div>
            </dl>
          </div>
          <div class="link"><label for="pub-link">Public event page</label>
            <div class="lr"><input id="pub-link" readonly [value]="publicLink()" (focus)="$any($event.target).select()"/>
              <button type="button" class="dd-btn" (click)="copy()"><dd-icon name="copy" [size]="16"/> Copy</button>
              <a class="dd-btn dd-btn--ghost" [href]="publicLink()" target="_blank" rel="noopener">Open</a></div>
            @if (e.status !== 'PUBLISHED') {<small>This event is not published yet, so the public page is hidden.</small>}</div>
        }
        @case ('tickets') {<dd-ticket-types [eventId]="e.id" [timezone]="e.timezone" [currency]="e.currency" (changed)="refreshStats()"/>}
        @case ('attendees') {<dd-event-attendees [eventId]="e.id"/>}
        @case ('bookings') {<dd-event-records kind="bookings" [eventId]="e.id"/>}
        @case ('feedback') {<dd-event-records kind="feedback" [eventId]="e.id"/>}
        @case ('gallery') {<dd-event-records kind="gallery" [eventId]="e.id"/>}
        @case ('staff') {<dd-event-staff [eventId]="e.id"/>}
        @case ('schedule') {<dd-activities [eventId]="e.id" [timezone]="e.timezone" [defaultStart]="e.startAt"/>}
      }
    </section>

    <dd-cancel-event-modal [open]="cancelOpen()" [eventTitle]="e.title" (closed)="cancelOpen.set(false)" (confirmed)="cancel($event)"/>
  }`,
  styles: [`
    :host{display:flex;flex-direction:column;gap:16px}.err{display:flex;gap:12px;align-items:center;flex-wrap:wrap;color:var(--dd-danger-text)}
    .hero{padding:0;overflow:hidden}.banner{height:200px;background:linear-gradient(135deg,#f47b32,#17182d) center/cover}
    .hd{display:flex;justify-content:space-between;gap:16px;padding:18px 20px 8px;flex-wrap:wrap}.tt{min-width:0;flex:1 1 300px}
    .back{display:inline-flex;align-items:center;gap:4px;color:var(--dd-text-muted);font-size:12.5px;margin-bottom:6px}
    h2{font-size:22px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;overflow-wrap:anywhere}.m{display:flex;gap:6px;align-items:center;color:var(--dd-text-muted);margin:6px 0 0}
    .acts{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-start}.acts a.dd-btn{display:inline-flex;align-items:center}.warn{color:var(--dd-danger-text);background:var(--dd-danger-soft)}
    .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;padding:12px 20px 20px}.stats>div{background:var(--dd-surface-2);border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:4px;min-width:0}
    .stats span{font-size:12px;color:var(--dd-text-muted)}.stats strong{font-size:17px;overflow-wrap:anywhere}.pb{height:6px;background:var(--dd-track);border-radius:99px;overflow:hidden}.pb i{display:block;height:100%;background:var(--dd-primary)}
    .tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px}.tabs button{border:0;background:var(--dd-surface);border-radius:999px;padding:0 18px;min-height:40px;font-weight:600;color:var(--dd-text-muted);white-space:nowrap;box-shadow:var(--dd-shadow)}
    .tabs button.on{background:var(--dd-primary-strong);color:#fff}.panel{min-width:0}
    .ov{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:28px}h3{font-size:15px;margin:0 0 8px}.desc{white-space:pre-line;color:#4a4a52;margin:0 0 16px;overflow-wrap:anywhere}
    dl{margin:0;display:flex;flex-direction:column;gap:10px}dl>div{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid var(--dd-border);padding-bottom:8px}dt{color:var(--dd-text-muted)}dd{margin:0;font-weight:600;text-align:right;overflow-wrap:anywhere}
    .link{margin-top:20px;border-top:1px solid var(--dd-border);padding-top:16px}.link label{font-weight:600;display:block;margin-bottom:6px}.link small{color:var(--dd-text-muted);display:block;margin-top:6px}
    .lr{display:flex;gap:8px;flex-wrap:wrap}.lr input{flex:1 1 240px;min-width:0;border:1px solid var(--dd-border);border-radius:10px;padding:0 12px;min-height:40px;font:inherit;background:var(--dd-surface-2)}
    .lr .dd-btn{display:inline-flex;align-items:center;gap:6px}
    @media (max-width:900px){.stats{grid-template-columns:1fr 1fr}.ov{grid-template-columns:1fr}}
    @media (max-width:560px){.banner{height:140px}.acts .dd-btn{flex:1 1 auto;justify-content:center}}
  `],
})
export class EventDetailComponent implements OnInit {
  private api = inject(ApiService);
  private actions = inject(EventActions);
  private auth = inject(AuthService);
  can = { own: this.auth.hasRole(...ACCESS.eventOwn), manage: this.auth.hasRole(...ACCESS.eventManage), feature: this.auth.hasRole(...ACCESS.eventFeature) };
  private router = inject(Router);
  private toast = inject(ToastService);
  private baseCurrency = inject(PublicConfig).currency;
  /** The event sells in its own currency; the platform base is only the fallback. */
  currency = computed(() => this.ev()?.currency || this.baseCurrency());

  id = input.required<string>();
  ev = signal<EventDto | null>(null);
  types = signal<TicketType[]>([]);
  loading = signal(true); error = signal(''); busy = signal(false);
  tab = signal<Tab>('overview');
  cancelOpen = signal(false);
  tabs = [
    { id: 'overview', label: 'Overview' }, { id: 'tickets', label: 'Tickets' }, { id: 'attendees', label: 'Attendees' },
    { id: 'staff', label: 'Staff' }, { id: 'schedule', label: 'Schedule' },
    { id: 'bookings', label: 'Bookings' }, { id: 'feedback', label: 'Feedback' }, { id: 'gallery', label: 'Gallery' },
  ].filter(t => t.id === 'overview' || this.auth.hasRole(...(TAB_ACCESS[t.id as Tab] ?? ACCESS.eventManage))) as { id: Tab; label: string }[];
  pct = computed(() => { const e = this.ev(); return e && e.capacity ? Math.min(100, Math.round(e.ticketsSold / e.capacity * 100)) : 0; });
  revenue = computed(() => this.types().reduce((s, t) => s + (t.revenue ?? 0), 0));
  publicLink = computed(() => `${location.origin}/events/${this.id()}`);

  ngOnInit() { this.load(); }

  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<EventDto>(`/events/${this.id()}`).subscribe({
      next: e => { this.ev.set(e); this.loading.set(false); this.loadTypes(); },
      error: e => { this.error.set(errorMessage(e, 'Could not load this event.')); this.loading.set(false); },
    });
  }
  private loadTypes() { this.api.get<TicketType[]>(`/events/${this.id()}/ticket-types`).subscribe({ next: t => this.types.set(t), error: () => undefined }); }
  refreshStats() {
    this.loadTypes();
    this.api.get<EventDto>(`/events/${this.id()}`).subscribe({ next: e => this.ev.set(e), error: () => undefined });
  }

  private async act(p: Promise<EventDto | boolean | null>) { this.busy.set(true); const r = await p; this.busy.set(false); if (r) this.refreshStats(); }
  feature() { return this.act(this.actions.feature(this.ev()!)); }
  publish() { return this.act(this.actions.publish(this.ev()!)); }
  unpublish() { return this.act(this.actions.unpublish(this.ev()!)); }
  async duplicate() {
    this.busy.set(true); const c = await this.actions.duplicate(this.ev()!); this.busy.set(false);
    if (c && typeof c === 'object' && 'id' in c) this.router.navigate(['/app/events', (c as EventDto).id]);
  }
  cancel(reason: string) { this.cancelOpen.set(false); return this.act(this.actions.cancel(this.ev()!, reason)); }
  async remove() {
    this.busy.set(true); const ok = await this.actions.remove(this.ev()!); this.busy.set(false);
    if (ok) this.router.navigate(['/app/events']);
  }
  copy() {
    navigator.clipboard.writeText(this.publicLink()).then(() => this.toast.success('Link copied'), () => this.toast.error('Could not copy. Select the link and copy it manually.'));
  }
}
