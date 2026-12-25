import { DatePipe, LowerCasePipe, NgTemplateOutlet } from '@angular/common';
import { ZonedDatePipe } from '../../shared/pipes/zoned-date.pipe';
import { wallClock } from './calendar-time';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CalendarItem, EventDto } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { dayKey } from '../../shared/components/calendar-widget';
import { IconComponent } from '../../shared/components/icon';
import { BadgeComponent, LoadingComponent, ModalComponent } from '../../shared/components/ui';
import { ActivitiesComponent } from '../events/event-activities';
import { EventActions } from '../events/event-helpers';

type View = 'month' | 'week' | 'day';
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

@Component({
  selector: 'dd-calendar',
  imports: [ZonedDatePipe, DatePipe, LowerCasePipe, NgTemplateOutlet, RouterLink, IconComponent, ModalComponent, BadgeComponent, LoadingComponent, ActivitiesComponent],
  template: `
  <section class="dd-card">
    <div class="tb">
      <div class="nav">
        <button type="button" class="dd-btn dd-btn--ghost" (click)="today()">Today</button>
        <button type="button" class="ib" (click)="move(-1)" aria-label="Previous"><dd-icon name="chevronLeft" [size]="16"/></button>
        <button type="button" class="ib" (click)="move(1)" aria-label="Next"><dd-icon name="chevronRight" [size]="16"/></button>
        <h2 aria-live="polite">{{ title() }}</h2>
      </div>
      <div class="rt">
        <div class="seg" role="group" aria-label="Calendar view">
          @for (v of views; track v) {<button type="button" [class.on]="view()===v" [attr.aria-pressed]="view()===v" (click)="setView(v)">{{ v.charAt(0).toUpperCase() + v.slice(1) }}</button>}
        </div>
        <a class="dd-btn nb" routerLink="/app/events/new"><dd-icon name="plus" [size]="16"/> New event</a>
      </div>
    </div>
    <div class="key"><span><i class="c-UPCOMING"></i>Upcoming</span><span><i class="c-ONGOING"></i>Ongoing</span><span><i class="c-COMPLETED"></i>Completed</span>
      <span><i class="c-DRAFT"></i>Draft</span><span><i class="c-CANCELLED"></i>Cancelled</span><span><i class="c-ACTIVITY"></i>Activity</span></div>

    @if (error()) {<div class="err" role="alert">{{ error() }} <button class="dd-btn dd-btn--ghost" (click)="load()">Retry</button></div>}
    @if (loading() && !items().length) {<dd-loading/>}
    @else {
      <div [class.busy]="loading()">
        @switch (view()) {
          @case ('month') {
            <div class="scroll"><div class="month">
              @for (w of weekdays; track w) {<div class="wh">{{ w }}</div>}
              @for (d of days(); track d.getTime()) {
                <div class="cell" [class.out]="d.getMonth() !== cursor().getMonth()" [class.today]="isToday(d)" (click)="create(d)">
                  <button type="button" class="dn" (click)="create(d); $event.stopPropagation()" [attr.aria-label]="'Create event on ' + (d | date:'MMMM d, y')">{{ d.getDate() }}</button>
                  @for (it of forDay(d).slice(0, 3); track it.kind + it.id) {
                    <button type="button" class="chip" [class]="'chip c-' + it.status" (click)="open(it); $event.stopPropagation()" [title]="it.title">
                      <span class="t">{{ it.startAt | zdate:'h:mm a':it.timezone | lowercase }}</span> {{ it.title }}</button>
                  }
                  @if (forDay(d).length > 3) {<button type="button" class="more" (click)="drill(d); $event.stopPropagation()">+{{ forDay(d).length - 3 }} more</button>}
                </div>
              }
            </div></div>
          }
          @case ('week') { <ng-container *ngTemplateOutlet="grid"/> }
          @case ('day') { <ng-container *ngTemplateOutlet="grid"/> }
        }
      </div>
    }
  </section>

  <ng-template #grid>
    <div class="scroll"><div class="tg" [style.--cols]="days().length">
      <div class="tg-head"><span class="gut"></span>
        @for (d of days(); track d.getTime()) {
          <div class="th" [class.today]="isToday(d)"><span>{{ d | date:'EEE' }}</span>
            <button type="button" class="dn" (click)="create(d)" [attr.aria-label]="'Create event on ' + (d | date:'MMMM d, y')">{{ d.getDate() }}</button></div>
        }
      </div>
      <div class="tg-body" role="grid" [attr.aria-label]="view() + ' schedule'">
        <div class="hours">@for (h of hours; track h) {<div class="hr"><span>{{ hourLabel(h) }}</span></div>}</div>
        @for (d of days(); track d.getTime()) {
          <div class="dcol" [class.today]="isToday(d)" (dblclick)="create(d)">
            @for (h of hours; track h) {<div class="slot"></div>}
            @for (p of placed(d); track p.it.kind + p.it.id) {
              <button type="button" [class]="'ev c-' + p.it.status" (click)="open(p.it)"
                [style.top.px]="p.top" [style.height.px]="p.height" [style.left.%]="p.left" [style.width.%]="p.width" [title]="p.it.title">
                <span class="t">{{ p.it.startAt | zdate:'h:mm a':p.it.timezone }}</span><strong>{{ p.it.title }}</strong></button>
            }
            @if (isToday(d)) {<i class="now" [style.top.px]="nowTop()"></i>}
          </div>
        }
      </div>
      @if (!hasItems()) {<p class="none big">Nothing scheduled {{ view() === 'day' ? 'for this day' : 'this week' }}.</p>}
    </div></div>
  </ng-template>

  <dd-modal [open]="!!sel()" [title]="sel()?.kind === 'ACTIVITY' ? 'Activity' : 'Event'" [width]="680" (closed)="close()">
    @if (sel(); as it) {
      <div class="md">
        <h3>{{ it.title }}</h3>
        <p class="mm"><dd-icon name="clock" [size]="14"/> {{ it.startAt | zdate:'EEE, MMM d, y · h:mm a':it.timezone }}{{ it.endAt ? ' - ' + (it.endAt | zdate:'h:mm a z':it.timezone) : '' }}</p>
        @if (it.location) {<p class="mm"><dd-icon name="pin" [size]="14"/> {{ it.location }}</p>}
        <p class="mm">@if (it.kind === 'EVENT') {<dd-badge [value]="it.status"/>} @else {<dd-badge value="ACTIVE"/> Part of the event schedule} @if (it.category) {<span class="cat">{{ it.category }}</span>}</p>

        @if (evLoading()) {<dd-loading/>}
        @if (evError()) {<p class="e" role="alert">{{ evError() }}</p>}
        <div class="ma">
          <a class="dd-btn" [routerLink]="['/app/events', it.eventId]" (click)="close()">Open event</a>
          <a class="dd-btn dd-btn--ghost" [routerLink]="['/app/events', it.eventId, 'edit']" (click)="close()">Edit</a>
          @if (ev(); as e) {
            @if (e.ticketsSold === 0) {<button type="button" class="dd-btn dd-btn--ghost del" (click)="remove(e)" [disabled]="busy()">Delete</button>}
            @else {<span class="hint">Events with sold tickets can't be deleted. Cancel the event instead.</span>}
          }
        </div>
        <hr/>
        <dd-activities [eventId]="it.eventId" [timezone]="ev()?.timezone ?? 'UTC'" [defaultStart]="it.startAt" (changed)="load()"/>
      </div>
    }
  </dd-modal>`,
  styles: [`
    :host{display:block}.tb{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
    .nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap}h2{font-size:18px;margin-left:6px}.rt{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
    .ib{width:40px;height:40px;border-radius:50%;border:1px solid var(--dd-border);background:var(--dd-surface);display:grid;place-items:center}
    .seg{display:inline-flex;background:var(--dd-track);border-radius:999px;padding:3px}.seg button{border:0;background:none;border-radius:999px;padding:0 16px;min-height:36px;font-weight:600;color:var(--dd-text-muted)}
    .seg button.on{background:var(--dd-primary-strong);color:#fff}.nb{display:inline-flex;align-items:center;gap:6px}
    .key{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--dd-text-muted);margin-bottom:12px}.key span{display:flex;align-items:center;gap:6px}.key i{width:10px;height:10px;border-radius:3px}
    .busy{opacity:.55;transition:opacity .15s}.err{color:var(--dd-danger-text);padding:10px 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
    .scroll{overflow-x:auto}.month{display:grid;grid-template-columns:repeat(7,minmax(104px,1fr));border-left:1px solid var(--dd-border);border-top:1px solid var(--dd-border)}
    .wh{padding:8px;text-align:center;font-size:12px;font-weight:600;color:var(--dd-text-muted);border-right:1px solid var(--dd-border);border-bottom:1px solid var(--dd-border);background:var(--dd-surface-2)}
    .cell{min-height:112px;padding:4px;border-right:1px solid var(--dd-border);border-bottom:1px solid var(--dd-border);display:flex;flex-direction:column;gap:3px;cursor:pointer;min-width:0}
    .cell:hover{background:var(--dd-tint)}.cell.out{background:var(--dd-surface-2);color:var(--dd-text-muted)}
    .dn{width:28px;height:28px;border-radius:50%;border:0;background:none;font-size:12.5px;font-weight:600;color:inherit;align-self:flex-start;padding:0}
    .dn:hover{background:var(--dd-primary-soft)}.today .dn{background:var(--dd-primary-strong);color:#fff}
    .chip{border:0;border-radius:6px;padding:3px 6px;font-size:11.5px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:100%;min-height:22px;color:#fff}
    .chip .t{font-weight:600}.more{border:0;background:none;color:var(--dd-primary-text);font-size:11.5px;font-weight:600;text-align:left;min-height:22px}
    .c-UPCOMING{background:#c4520d}.c-ONGOING{background:#1d7449}.c-COMPLETED{background:#6b6b78}.c-DRAFT{background:#8a5d0a}.c-CANCELLED{background:#b32d2d}
    .c-ACTIVITY{background:var(--dd-surface)!important;color:var(--dd-navy)!important;border:1.5px dashed #17182d}.key .c-ACTIVITY{border:1.5px dashed #17182d}
    .week{display:grid;grid-template-columns:repeat(7,minmax(128px,1fr));gap:8px}.col{background:var(--dd-surface-2);border-radius:12px;padding:8px;display:flex;flex-direction:column;gap:6px;min-height:240px;min-width:0}
    .col.today{background:var(--dd-primary-soft)}.ch{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--dd-text-muted);font-weight:600}.today .ch .dn{background:var(--dd-primary-strong);color:#fff}
    .chip.block{white-space:normal;display:flex;flex-direction:column;gap:1px;padding:6px 8px}.chip.block strong{font-size:12px;overflow-wrap:anywhere}
    .none{color:var(--dd-text-muted);font-size:12px;text-align:center;margin-top:10px}.none.big{font-size:14px;padding:30px 0}
    .dh{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}.dh h3{font-size:16px}
    .row{display:flex;gap:12px;align-items:center;width:100%;border:1px solid var(--dd-border);background:var(--dd-surface);border-radius:12px;padding:10px 12px;margin-bottom:8px;text-align:left;min-height:56px}
    .tm{width:84px;font-weight:600;flex:none}.tm small{display:block;color:var(--dd-text-muted);font-weight:400;font-size:11.5px}.bar{width:4px;align-self:stretch;border-radius:4px;flex:none}
    .inf{flex:1;min-width:0}.inf strong{display:block;overflow-wrap:anywhere}.inf small{color:var(--dd-text-muted)}
    .tg{min-width:calc(56px + var(--cols) * 120px)}.tg-head,.tg-body{display:grid;grid-template-columns:56px repeat(var(--cols),minmax(0,1fr))}
    .th{display:flex;align-items:center;justify-content:center;gap:6px;padding:6px;font-size:12px;font-weight:600;color:var(--dd-text-muted);border-bottom:1px solid var(--dd-border);position:sticky;top:0;background:var(--dd-surface)}
    .th.today .dn{background:var(--dd-primary-strong);color:#fff}.tg-body{position:relative;max-height:640px;overflow-y:auto}
    .hours .hr{height:48px;font-size:11px;color:var(--dd-text-muted);text-align:right;padding-right:8px;transform:translateY(-7px)}
    .dcol{position:relative;border-left:1px solid var(--dd-border)}.dcol.today{background:var(--dd-tint)}.slot{height:48px;border-top:1px solid var(--dd-border)}
    .ev{position:absolute;border:0;border-radius:6px;padding:2px 6px;font-size:11.5px;text-align:left;overflow:hidden;color:#fff;display:flex;flex-direction:column;gap:0;box-shadow:0 0 0 1px #fff;min-height:20px}
    .ev .t{font-weight:600}.ev strong{font-size:12px;overflow:hidden;text-overflow:ellipsis}
    .now{position:absolute;left:0;right:0;height:2px;background:var(--dd-danger);z-index:2}
    .md h3{font-size:18px;margin-bottom:8px;overflow-wrap:anywhere}.mm{display:flex;gap:8px;align-items:center;color:var(--dd-text-muted);margin:6px 0;flex-wrap:wrap}
    .cat{background:var(--dd-primary-soft);color:var(--dd-primary-text);border-radius:6px;padding:1px 8px;font-weight:600;font-size:12px}
    .ma{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0;align-items:center}.ma a{display:inline-flex;align-items:center}.del{background:var(--dd-danger-soft);color:var(--dd-danger-text)}.hint{font-size:12px;color:var(--dd-text-muted)}
    hr{border:0;border-top:1px solid var(--dd-border);margin:6px 0 16px}.e{color:var(--dd-danger-text)}
  `],
})
export class CalendarComponent implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);
  private actions = inject(EventActions);

  views: View[] = ['month', 'week', 'day'];
  weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  view = signal<View>('month');
  cursor = signal(startOfDay(new Date()));
  items = signal<CalendarItem[]>([]);
  loading = signal(true); error = signal('');
  sel = signal<CalendarItem | null>(null);
  ev = signal<EventDto | null>(null); evLoading = signal(false); evError = signal(''); busy = signal(false);

  days = computed(() => {
    const c = this.cursor(), v = this.view();
    if (v === 'day') return [c];
    if (v === 'week') { const s = addDays(c, -c.getDay()); return Array.from({ length: 7 }, (_, i) => addDays(s, i)); }
    const first = new Date(c.getFullYear(), c.getMonth(), 1);
    const s = addDays(first, -first.getDay());
    const weeks = Math.ceil((first.getDay() + new Date(c.getFullYear(), c.getMonth() + 1, 0).getDate()) / 7);
    return Array.from({ length: weeks * 7 }, (_, i) => addDays(s, i));
  });
  title = computed(() => {
    const c = this.cursor(), v = this.view();
    if (v === 'month') return c.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    if (v === 'day') return c.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const d = this.days();
    return `${d[0].toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} - ${d[6].toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  });
  byDay = computed(() => {
    const m = new Map<string, CalendarItem[]>();
    for (const it of this.items()) {
      const s = startOfDay(wallClock(it.startAt, it.timezone));
      const endT = it.endAt ? wallClock(it.endAt, it.timezone).getTime() : s.getTime();
      for (let d = s, n = 0; (d.getTime() <= endT) && n < 60; d = addDays(d, 1), n++) {
        // an item ending exactly at midnight does not occupy the next day
        if (n > 0 && d.getTime() === endT) break;
        const k = dayKey(d); (m.get(k) ?? m.set(k, []).get(k)!).push(it);
      }
    }
    return m;
  });

  hours = Array.from({ length: 24 }, (_, i) => i);
  hourLabel(h: number) { return h === 0 ? '' : new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' }); }
  hasItems = computed(() => this.days().some(d => this.forDay(d).length > 0));
  nowTop() { const n = new Date(); return (n.getHours() + n.getMinutes() / 60) * 48; }

  /** Position items of one day on a 48px/hour grid; overlapping items share the width. */
  placed(d: Date) {
    const ds = startOfDay(d).getTime(), de = addDays(d, 1).getTime();
    const list = this.forDay(d).map(it => {
      const s = Math.max(wallClock(it.startAt, it.timezone).getTime(), ds);
      const e = Math.min(it.endAt ? wallClock(it.endAt, it.timezone).getTime() : s + 3600_000, de);
      return { it, s, e: Math.max(e, s + 30 * 60_000) };
    }).sort((x, y) => x.s - y.s);
    // Overlapping items form a cluster and share that cluster's width; an item with nothing beside it uses the full width.
    const out: { it: CalendarItem; s: number; e: number; lane: number; lanes: number }[] = [];
    let cluster: typeof out = [], laneEnds: number[] = [], clusterEnd = -Infinity;
    const close = () => { const n = Math.max(1, laneEnds.length); cluster.forEach(c => c.lanes = n); out.push(...cluster); cluster = []; laneEnds = []; };
    for (const p of list) {
      if (p.s >= clusterEnd) close();
      let lane = laneEnds.findIndex(end => end <= p.s); if (lane < 0) { lane = laneEnds.length; laneEnds.push(0); }
      laneEnds[lane] = p.e; clusterEnd = Math.max(clusterEnd, p.e);
      cluster.push({ ...p, lane, lanes: 1 });
    }
    close();
    return out.map(p => ({ it: p.it, top: ((p.s - ds) / 3600_000) * 48, height: Math.max(20, ((p.e - p.s) / 3600_000) * 48 - 2),
      left: (p.lane / p.lanes) * 100, width: 100 / p.lanes }));
  }

  ngOnInit() { this.load(); }
  forDay(d: Date) { return this.byDay().get(dayKey(d)) ?? []; }
  isToday(d: Date) { return dayKey(d) === dayKey(new Date()); }

  load() {
    const d = this.days(); const from = d[0], to = addDays(d[d.length - 1], 1);
    this.loading.set(true); this.error.set('');
    this.api.get<CalendarItem[]>('/calendar', { from: from.toISOString(), to: to.toISOString() }).subscribe({
      next: l => { this.items.set(l); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e, 'Could not load the calendar.')); this.loading.set(false); },
    });
  }
  setView(v: View) { this.view.set(v); this.load(); }
  today() { this.cursor.set(startOfDay(new Date())); this.load(); }
  move(n: number) {
    const c = this.cursor(), v = this.view();
    this.cursor.set(v === 'month' ? new Date(c.getFullYear(), c.getMonth() + n, 1) : addDays(c, n * (v === 'week' ? 7 : 1)));
    this.load();
  }
  drill(d: Date) { this.cursor.set(d); this.view.set('day'); this.load(); }
  create(d: Date) { this.router.navigate(['/app/events/new'], { queryParams: { date: dayKey(d) } }); }

  open(it: CalendarItem) {
    this.sel.set(it); this.ev.set(null); this.evError.set(''); this.evLoading.set(true);
    this.api.get<EventDto>(`/events/${it.eventId}`).subscribe({
      next: e => { this.ev.set(e); this.evLoading.set(false); },
      error: e => { this.evError.set(errorMessage(e, 'Could not load event details.')); this.evLoading.set(false); },
    });
  }
  close() { this.sel.set(null); }
  async remove(e: EventDto) {
    this.busy.set(true); const ok = await this.actions.remove(e); this.busy.set(false);
    if (ok) { this.close(); this.load(); }
  }
}
