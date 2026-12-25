import { DatePipe } from '@angular/common';
import { ZonedDatePipe } from '../../shared/pipes/zoned-date.pipe';
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CheckInOutcome, CheckInStats, DoorEvent } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { AttendeeListComponent } from '../attendees/attendee-list';
import { IconComponent } from '../../shared/components/icon';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { EmptyStateComponent, LoadingComponent } from '../../shared/components/ui';
import { QrScannerComponent } from './qr-scanner';

const KEY = 'dodem.checkin.event';
interface Scan { code: string; outcome: CheckInOutcome; at: Date; }

@Component({
  selector: 'dd-check-in',
  imports: [ZonedDatePipe, DatePipe, FormsModule, IconComponent, EmptyStateComponent, LoadingComponent, QrScannerComponent, AttendeeListComponent],
  template: `
  <div class="card sel">
    <div class="fld"><label for="ev">Event</label>
      <select id="ev" [ngModel]="eventId()" (ngModelChange)="select($event)" [disabled]="loadingEvents()">
        <option [ngValue]="null">{{ loadingEvents() ? 'Loading events…' : 'Select an event to start' }}</option>
        @for (e of events(); track e.id) {<option [ngValue]="e.id">{{ e.title }} · {{ e.startAt | zdate:'MMM d, h:mm a z':e.timezone }}</option>}</select></div>
    @if (eventsError()) {<div class="err-box" style="margin:12px 0 0">{{ eventsError() }}<button class="btn plain" (click)="loadEvents()">Retry</button></div>}
  </div>

  @if (loadingEvents()) {<dd-loading/>}
  @else if (!events().length && !eventsError()) {<div class="card"><dd-empty icon="scan" title="No events available" text="You have no events to check in right now. Ask an organizer to assign you to an event."/></div>}
  @else if (eventId() === null) {<div class="card"><dd-empty icon="scan" title="Choose an event" text="Select an event above to begin scanning tickets."/></div>}
  @else {
    <div class="card stats">
      @if (stats(); as s) {
        <div class="ring" [style.background]="'conic-gradient(var(--dd-primary) ' + s.percentage * 3.6 + 'deg, var(--dd-border) 0)'"><div class="in"><strong>{{ s.percentage.toFixed(0) }}%</strong></div></div>
        <div class="nums"><div><span class="sub">Total</span><strong>{{ s.total }}</strong></div><div><span class="sub">Checked in</span><strong class="ok">{{ s.checkedIn }}</strong></div><div><span class="sub">Remaining</span><strong>{{ s.remaining }}</strong></div></div>
      } @else {<dd-loading/>}
    </div>

    <div class="cols">
      <div class="card"><h3>Scan ticket</h3>
        <dd-qr-scanner (scanned)="validate($event)"/>
        <form class="manual" (ngSubmit)="submitManual()"><div class="fld grow"><label for="mc">Enter ticket code manually</label>
          <input id="mc" name="code" [(ngModel)]="manual" autocomplete="off" autocapitalize="characters" placeholder="e.g. DD-ABC123"/></div>
          <button class="btn" [disabled]="busy() || !manual.trim()">{{ busy() ? 'Checking…' : 'Check in' }}</button></form>
      </div>
      <div class="card"><h3>Result</h3>
        @if (result(); as r) {
          <div class="res" [class]="tone(r.outcome)" role="alert">
            <dd-icon [name]="r.outcome.result === 'CHECKED_IN' ? 'check' : 'alert'" [size]="40"/>
            <div class="rt">{{ title(r.outcome) }}</div>
            @if (r.outcome.ticket; as t) {<div class="who">{{ t.attendeeName }}</div><div>{{ t.ticketTypeName }} · Booking {{ t.bookingReference }}</div>}
            @if (r.outcome.result === 'ALREADY_CHECKED_IN' && r.outcome.checkedAt) {<div>Checked in at {{ r.outcome.checkedAt | date:'h:mm a, MMM d' }}</div>}
            @if (r.outcome.result !== 'CHECKED_IN') {<div class="m">{{ r.outcome.message }}</div>}
          </div>
        } @else {<div class="res idle"><dd-icon name="scan" [size]="36"/><div>Waiting for a scan</div></div>}
        <h3 style="margin-top:18px">Recent scans</h3>
        @if (!recent().length) {<p class="muted">No scans yet this session.</p>}
        <ul class="rec">@for (s of recent(); track $index) {<li><span class="dotc" [class]="tone(s.outcome)"></span>
          <span class="rn">{{ s.outcome.ticket?.attendeeName || s.code }}<span class="sub">{{ s.outcome.message }}</span></span><span class="sub">{{ s.at | date:'h:mm:ss a' }}</span></li>}</ul>
      </div>
    </div>

    <div class="card" style="margin-top:16px"><h3>Attendees</h3>
      <dd-attendee-list [eventId]="eventId()!" [refreshKey]="refreshKey()" [busy]="busy()" (checkIn)="validate($event)"/></div>
  }`,
  styles: [PAGE_CSS, `.sel{margin-bottom:16px}.stats{display:flex;align-items:center;gap:24px;margin-bottom:16px;flex-wrap:wrap}
    .ring{width:96px;height:96px;border-radius:50%;display:grid;place-items:center;flex:none}.ring .in{width:74px;height:74px;border-radius:50%;background:var(--dd-surface);display:grid;place-items:center;font-size:18px}
    .nums{display:flex;gap:28px;flex-wrap:wrap}.nums div{display:flex;flex-direction:column}.nums strong{font-size:26px}.ok{color:var(--dd-success-text)}
    .cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px}.manual{display:flex;gap:10px;align-items:flex-end;margin-top:16px}
    .res{border-radius:16px;padding:22px 18px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px;min-height:180px;justify-content:center}
    .res.ok{background:var(--dd-success-soft);color:#1f7a4f}.res.warn{background:var(--dd-warning-soft);color:#8a6212}.res.bad{background:var(--dd-danger-soft);color:#b83d3d}.res.idle{background:var(--dd-surface-2);color:var(--dd-text-muted)}
    .rt{font-size:22px;font-weight:700}.who{font-size:20px;font-weight:600}.m{font-size:14px}
    .rec{list-style:none;margin:0;padding:0}.rec li{display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--dd-border)}.rn{flex:1;display:flex;flex-direction:column;min-width:0;overflow-wrap:anywhere}
    .dotc{width:10px;height:10px;border-radius:50%;flex:none}.dotc.ok{background:var(--dd-success)}.dotc.warn{background:var(--dd-warning)}.dotc.bad{background:var(--dd-danger)}`],
})
export class CheckInComponent implements OnDestroy {
  private api = inject(ApiService); private toast = inject(ToastService);
  events = signal<DoorEvent[]>([]); loadingEvents = signal(true); eventsError = signal('');
  eventId = signal<number | null>(null); stats = signal<CheckInStats | null>(null);
  result = signal<Scan | null>(null); recent = signal<Scan[]>([]); busy = signal(false); refreshKey = signal(0);
  manual = '';
  private timer = setInterval(() => this.loadStats(), 15000);
  private lastCode = ''; private lastAt = 0;
  hasEvent = computed(() => this.eventId() !== null);

  constructor() { this.loadEvents(); }
  ngOnDestroy() { clearInterval(this.timer); }

  loadEvents() {
    this.loadingEvents.set(true); this.eventsError.set('');
    this.api.get<DoorEvent[]>('/checkin/events').subscribe({
      next: l => {
        this.events.set(l); this.loadingEvents.set(false);
        const saved = Number(localStorage.getItem(KEY));
        if (saved && l.some(e => e.id === saved)) this.select(saved); else if (l.length === 1) this.select(l[0].id);
      },
      error: e => { this.loadingEvents.set(false); this.eventsError.set(errorMessage(e)); this.toast.error(errorMessage(e)); },
    });
  }
  select(id: number | null) {
    this.eventId.set(id); this.stats.set(null); this.result.set(null); this.recent.set([]);
    if (id === null) { localStorage.removeItem(KEY); return; }
    localStorage.setItem(KEY, String(id)); this.loadStats();
  }
  loadStats() {
    const id = this.eventId(); if (id === null) return;
    this.api.get<CheckInStats>(`/checkin/events/${id}/stats`).subscribe({ next: s => { if (this.eventId() === id) this.stats.set(s); }, error: () => undefined });
  }
  submitManual() { const c = this.manual.trim(); if (c) { this.validate(c, true); this.manual = ''; } }

  validate(raw: string, force = false) {
    const id = this.eventId(); const code = raw.trim();
    if (id === null || !code) return;
    const now = Date.now();
    if (!force && code === this.lastCode && now - this.lastAt < 3000) return;
    this.lastCode = code; this.lastAt = now;
    this.busy.set(true);
    this.api.post<CheckInOutcome>('/checkin/validate', { eventId: id, code }).subscribe({
      next: o => this.record(code, o),
      error: e => this.record(code, { success: false, result: 'INVALID', message: errorMessage(e, 'Could not validate this ticket.'), stats: this.stats() ?? { total: 0, checkedIn: 0, remaining: 0, percentage: 0 } }, true),
    });
  }
  private record(code: string, o: CheckInOutcome, failed = false) {
    this.busy.set(false);
    const scan = { code, outcome: o, at: new Date() };
    this.result.set(scan); this.recent.update(l => [scan, ...l].slice(0, 15));
    if (!failed) this.stats.set(o.stats);
    this.refreshKey.update(n => n + 1);
    if (failed) this.toast.error(o.message);
    if (navigator.vibrate) navigator.vibrate(o.result === 'CHECKED_IN' ? 80 : [60, 40, 60]);
  }
  tone(o: CheckInOutcome) { return o.result === 'CHECKED_IN' ? 'ok' : o.result === 'ALREADY_CHECKED_IN' ? 'warn' : 'bad'; }
  title(o: CheckInOutcome) {
    return { CHECKED_IN: 'Checked in', ALREADY_CHECKED_IN: 'Already checked in', WRONG_EVENT: 'Wrong event', CANCELLED: 'Ticket cancelled', INVALID: 'Invalid ticket' }[o.result];
  }
}
