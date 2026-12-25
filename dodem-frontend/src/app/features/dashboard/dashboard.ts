import { DatePipe } from '@angular/common';
import { ZonedDatePipe } from '../../shared/pipes/zoned-date.pipe';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChartConfiguration } from 'chart.js';
import { BaseChartDirective, provideCharts, withDefaultRegisterables } from 'ng2-charts';
import { Observable } from 'rxjs';
import { CalendarItem, Category, EventDto, Overview, PageDto, Popular, RevenueSeries, TicketSales } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { CalendarWidgetComponent, dayKey } from '../../shared/components/calendar-widget';
import { IconComponent } from '../../shared/components/icon';
import { EmptyStateComponent, EventCardComponent, LoadingComponent, SearchInputComponent, StatCardComponent } from '../../shared/components/ui';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ThemeService } from '../../core/services/theme.service';
import { PublicConfig } from '../events/event-helpers';

/** Small load-state holder so every dashboard card has its own loading/error/retry. */
class Section<T> {
  data = signal<T | null>(null); loading = signal(true); error = signal('');
  constructor(private fetch: () => Observable<T>, private msg: string) {}
  load() {
    this.loading.set(true); this.error.set('');
    this.fetch().subscribe({
      next: d => { this.data.set(d); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e, this.msg)); this.loading.set(false); },
    });
  }
}

const ORANGE = '#F47B32', NAVY = '#17182D', LIGHT_ORANGE = '#FBCDAE';
const pct = (n: number, total: number) => total ? Math.round((n / total) * 100) : 0;

@Component({
  selector: 'dd-dashboard',
  imports: [ZonedDatePipe, RouterLink, DatePipe, MoneyPipe, BaseChartDirective, StatCardComponent, EmptyStateComponent, LoadingComponent, SearchInputComponent,
    EventCardComponent, CalendarWidgetComponent, IconComponent],
  providers: [provideCharts(withDefaultRegisterables())],
  template: `
  <div class="page">
    <div class="main">
      <!-- stat cards -->
      <div class="stats">
        @if (overview.data(); as o) {
          <dd-stat-card icon="calendar" label="Upcoming Events" [value]="o.upcomingEvents"/>
          <dd-stat-card icon="bookings" label="Total Bookings" [value]="o.totalBookings"/>
          <dd-stat-card icon="ticket" label="Tickets Sold" [value]="o.ticketsSold"/>
        } @else if (overview.error()) {
          <div class="dd-card err full" role="alert">{{ overview.error() }} <button class="dd-btn dd-btn--ghost" (click)="overview.load()">Retry</button></div>
        } @else {
          @for (i of [1,2,3]; track i) {<div class="sk"></div>}
        }
      </div>

      <div class="charts">
        <!-- ticket sales -->
        <section class="dd-card">
          <div class="ch"><h3>Ticket Sales</h3>
            <select aria-label="Ticket sales period" (change)="setPeriod($any($event.target).value)">
              <option value="week" [selected]="period()==='week'">This Week</option><option value="month" [selected]="period()==='month'">This Month</option><option value="year" [selected]="period()==='year'">This Year</option></select></div>
          @if (sales.loading() && !sales.data()) {<div class="sk h220"></div>}
          @else if (sales.error()) {<div class="err" role="alert">{{ sales.error() }} <button class="dd-btn dd-btn--ghost" (click)="sales.load()">Retry</button></div>}
          @else if (sales.data(); as s) {
            <div class="donut">
              <canvas baseChart type="doughnut" [data]="donutData()" [options]="donutOptions" role="img" aria-label="Ticket sales breakdown"></canvas>
              <div class="mid"><span>Total Ticket</span><strong>{{ s.total }}</strong></div>
            </div>
            <ul class="legend">
              @for (r of salesRows(); track r.label) {
                <li><i [style.background]="r.color"></i><span class="lb">{{ r.label }}</span><span class="n">{{ r.count }}</span><span class="chip" [style.background]="r.chip" [style.color]="r.chipText">{{ r.pct }}%</span></li>
              }
            </ul>
          }
        </section>

        <!-- revenue -->
        <section class="dd-card">
          <div class="ch"><h3>Sales Revenue</h3>
            <select aria-label="Revenue range" (change)="setMonths(+$any($event.target).value)">
              <option value="8" [selected]="months()===8">Last 8 Months</option><option value="6" [selected]="months()===6">Last 6 Months</option><option value="12" [selected]="months()===12">Last 12 Months</option></select></div>
          @if (revenue.loading() && !revenue.data()) {<div class="sk h220"></div>}
          @else if (revenue.error()) {<div class="err" role="alert">{{ revenue.error() }} <button class="dd-btn dd-btn--ghost" (click)="revenue.load()">Retry</button></div>}
          @else if (revenue.data(); as r) {
            <div class="rev-top"><div><span class="mut">Total Revenue</span><strong class="big">{{ r.totalRevenue | money:r.currency }}</strong></div>
              <div class="lg"><span><i style="background:#F47B32"></i>Revenue</span><span><i style="background:#FBCDAE"></i>Profit</span></div></div>
            <div class="bar-wrap"><canvas baseChart type="bar" [data]="barData()" [options]="barOptions()" role="img" aria-label="Revenue and profit per month"></canvas></div>
          }
        </section>
      </div>

      <!-- popular events -->
      <section class="dd-card">
        <div class="ch"><h3>Popular Events</h3></div>
        @if (popular.loading() && !popular.data()) {<div class="sk h120"></div>}
        @else if (popular.error()) {<div class="err" role="alert">{{ popular.error() }} <button class="dd-btn dd-btn--ghost" (click)="popular.load()">Retry</button></div>}
        @else if (!popular.data()?.length) {<dd-empty icon="events" title="No popular events yet" text="Categories with ticket sales will be ranked here."/>}
        @else {
          <ul class="pop">
            @for (p of popular.data(); track p.category; let i = $index) {
              <li><span class="pc">{{ p.category }}</span>
                <div class="track"><div class="fill" [class.alt]="i % 2 === 1" [style.width.%]="barWidth(p.percentage)"><span>{{ p.percentage }}%</span></div></div>
                <span class="pn">{{ p.events }} {{ p.events === 1 ? 'Event' : 'Events' }}</span></li>
            }
          </ul>
        }
      </section>

      <!-- all events -->
      <section class="all">
        <div class="ah"><h3>All Events</h3><a class="dd-btn" routerLink="/app/events">View All Event</a></div>
        <div class="filters">
          <dd-search-input placeholder="Search events" [value]="q()" (search)="q.set($event); loadEvents()"/>
          <select aria-label="Sort events" (change)="setSort($any($event.target).value)">
            <option value="startAt:false">Date: soonest</option><option value="startAt:true">Date: latest</option>
            <option value="createdAt:true">Newest created</option><option value="title:false">Title A-Z</option></select>
        </div>
        <div class="chips" role="group" aria-label="Filter by category">
          <button type="button" [class.on]="categoryId()===''" (click)="setCat('')">All</button>
          @for (c of categories(); track c.id) {<button type="button" [class.on]="categoryId()===''+c.id" (click)="setCat(''+c.id)">{{ c.name }}</button>}
        </div>
        @if (events.loading() && !events.data()) {<div class="grid3"><div class="sk h220"></div><div class="sk h220"></div><div class="sk h220"></div></div>}
        @else if (events.error()) {<div class="dd-card err" role="alert">{{ events.error() }} <button class="dd-btn dd-btn--ghost" (click)="loadEvents()">Retry</button></div>}
        @else if (!events.data()?.content?.length) {<div class="dd-card"><dd-empty icon="events" title="No events found" text="Try another search or category, or create an event."><a class="dd-btn" routerLink="/app/events/new">Create event</a></dd-empty></div>}
        @else {<div class="grid3" [class.busy]="events.loading()">@for (e of events.data()!.content; track e.id) {<dd-event-card [event]="e" [link]="['/app/events', e.id]" [showPrice]="true" [currency]="currency()"/>}</div>}
      </section>
    </div>

    <aside class="side">
      <section class="dd-card up">
        <div class="ch"><h3>Upcoming Event</h3></div>
        @if (upcoming.loading()) {<div class="sk h220"></div>}
        @else if (upcoming.error()) {<div class="err" role="alert">{{ upcoming.error() }} <button class="dd-btn dd-btn--ghost" (click)="upcoming.load()">Retry</button></div>}
        @else if (upcoming.data(); as u) {
          <div class="uimg" [style.background-image]="u.bannerUrl ? 'url(' + u.bannerUrl + ')' : 'none'"><span class="pill">{{ u.categoryName }}</span></div>
          <h4 class="ut">{{ u.title }}</h4>
          <p class="um"><dd-icon name="pin" [size]="14"/>{{ u.location || u.venueName || 'Location to be announced' }}</p>
          @if (u.description) {<p class="ud">{{ u.description }}</p>}
          <p class="um dt"><dd-icon name="calendar" [size]="14"/>{{ u.startAt | zdate:'EEE, MMM d':u.timezone }} · {{ u.startAt | zdate:'h:mm a':u.timezone }} - {{ u.endAt | zdate:'h:mm a':u.timezone }}</p>
          <a class="dd-btn vd" [routerLink]="['/app/events', u.id]">View Details</a>
        } @else {<dd-empty icon="calendar" title="No upcoming event" text="Published events you create will show up here."><a class="dd-btn dd-btn--ghost" routerLink="/app/events/new">Create event</a></dd-empty>}
      </section>

      <section class="dd-card">
        <dd-calendar-widget [eventDays]="eventDays()" [selected]="selectedDay()" (monthChange)="loadMonth($event)" (dayClick)="selectDay($event)"/>
        <div class="sch">
          <div class="sh"><h4>{{ selectedDay() ? 'Scheduled on ' + selectedLabel() : 'Scheduled events' }}</h4>
            @if (selectedDay()) {<button type="button" class="lnk" (click)="selectedDay.set(null)">Show all</button>}</div>
          @if (calLoading()) {<dd-loading/>}
          @else if (calError()) {<div class="err" role="alert">{{ calError() }} <button class="dd-btn dd-btn--ghost" (click)="loadMonth()">Retry</button></div>}
          @else if (!scheduled().length) {<p class="mut empty">{{ selectedDay() ? 'No events on this day.' : 'No events scheduled this month.' }}</p>}
          @else {
            <ul>@for (it of scheduled(); track it.id; let i = $index) {
              <li><a [routerLink]="['/app/events', it.eventId]"><span class="db" [class.or]="i % 2 === 1"><b>{{ it.startAt | date:'d' }}</b><small>{{ it.startAt | date:'EEE' }}</small></span>
                <span class="di"><strong>{{ it.title }}</strong>
                  <span class="tg">@if (it.category) {<em>{{ it.category }}</em>}<span><dd-icon name="clock" [size]="12"/> {{ it.startAt | date:'h:mm a' }}{{ it.endAt ? ' - ' + (it.endAt | date:'h:mm a') : '' }}</span></span></span></a></li>}
            </ul>
          }
        </div>
      </section>
    </aside>
  </div>`,
  styles: [`
    :host{display:block}.page{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:20px;align-items:start}
    .main,.side{display:flex;flex-direction:column;gap:20px;min-width:0}
    .stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.full{grid-column:1/-1}
    .charts{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:20px}.charts>section{min-width:0}
    .ch{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px}.ch h3{font-size:16px}
    select{height:36px;border:1px solid var(--dd-border);border-radius:999px;padding:0 12px;background:var(--dd-surface);font:inherit;color:var(--dd-text);min-width:0}
    .sk{background:linear-gradient(90deg,var(--dd-track),var(--dd-surface-2),var(--dd-track));background-size:200% 100%;animation:sh 1.2s infinite;border-radius:16px;height:86px}.sk.h220{height:220px}.sk.h120{height:120px}
    @keyframes sh{to{background-position:-200% 0}}
    .err{color:var(--dd-danger-text);padding:16px;text-align:center;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap}
    .donut{position:relative;height:190px;max-width:220px;margin:0 auto 16px}.mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none}
    .mid span{font-size:12px;color:var(--dd-text-muted)}.mid strong{font-size:26px}
    .legend{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}.legend li{display:flex;align-items:center;gap:10px}
    .legend i{width:10px;height:10px;border-radius:50%;flex:none}.lb{flex:1}.n{font-weight:700}.chip{border-radius:999px;padding:2px 10px;font-size:12px;font-weight:600;min-width:48px;text-align:center}
    .rev-top{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap;margin-bottom:10px}.mut{color:var(--dd-text-muted);font-size:12px;display:block}.big{font-size:26px}
    .lg{display:flex;gap:14px;font-size:12px;color:var(--dd-text-muted)}.lg span{display:flex;align-items:center;gap:6px}.lg i{width:10px;height:10px;border-radius:50%}
    .bar-wrap{position:relative;height:240px}
    .pop{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:14px}.pop li{display:grid;grid-template-columns:130px minmax(0,1fr) 80px;gap:14px;align-items:center}
    .pc{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pn{text-align:right;color:var(--dd-text-muted)}
    .track{background:var(--dd-track);border-radius:999px;height:26px;overflow:hidden}.fill{height:100%;background:var(--dd-primary-strong);border-radius:999px;display:flex;align-items:center;justify-content:flex-end;padding:0 10px;color:#fff;font-size:12px;font-weight:700;min-width:48px}
    .fill.alt{background:var(--dd-navy)}
    .ah{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}.ah h3{font-size:18px}.ah a{display:inline-flex;align-items:center}
    .filters{display:flex;gap:10px;margin-bottom:12px;flex-wrap:wrap}.filters dd-search-input{flex:1 1 220px}
    .chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px;margin-bottom:12px}.chips button{border:1px solid var(--dd-border);background:var(--dd-surface);border-radius:999px;padding:0 16px;min-height:38px;white-space:nowrap;color:var(--dd-text)}
    .chips button.on{background:var(--dd-primary-strong);border-color:var(--dd-primary-strong);color:#fff}
    .grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.grid3.busy{opacity:.6}
    .up{padding:16px}.uimg{height:170px;border-radius:14px;background:linear-gradient(135deg,#f47b32,#17182d) center/cover;position:relative;margin-bottom:12px}
    .pill{position:absolute;left:10px;top:10px;background:var(--dd-surface);border-radius:999px;padding:3px 12px;font-size:12px;font-weight:600}
    .ut{font-size:16px;margin-bottom:6px;overflow-wrap:anywhere}.um{display:flex;gap:6px;align-items:center;color:var(--dd-text-muted);font-size:12.5px;margin:4px 0}
    .ud{color:#55555c;font-size:13px;margin:8px 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.dt{color:var(--dd-text);font-weight:500}
    .vd{display:flex;align-items:center;justify-content:center;margin-top:12px}
    .sch{margin-top:16px;border-top:1px solid var(--dd-border);padding-top:14px}.sh{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.sh h4{font-size:14px}
    .lnk{border:0;background:none;color:var(--dd-primary-text);font-weight:600;min-height:32px}.empty{text-align:center;padding:10px 0;margin:0}
    .sch ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}.sch li a{display:flex;gap:12px;align-items:center;border-radius:12px;padding:4px}.sch li a:hover{background:var(--dd-surface-2)}
    .db{width:52px;height:52px;border-radius:12px;background:var(--dd-navy);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;flex:none;line-height:1.1}
    .db.or{background:var(--dd-primary-strong)}.db b{font-size:18px}.db small{font-size:11px;opacity:.85}.di{display:flex;flex-direction:column;gap:4px;min-width:0}.di strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .tg{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--dd-text-muted);flex-wrap:wrap}.tg em{font-style:normal;background:var(--dd-primary-soft);color:var(--dd-primary-text);border-radius:6px;padding:1px 8px;font-weight:600}.tg span{display:inline-flex;gap:4px;align-items:center}
    @media (max-width:1100px){.page{grid-template-columns:minmax(0,1fr)}.side{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}}
    @media (max-width:900px){.grid3{grid-template-columns:repeat(2,minmax(0,1fr))}.charts{grid-template-columns:1fr}}
    @media (max-width:700px){.stats,.side,.grid3{grid-template-columns:1fr}.pop li{grid-template-columns:90px minmax(0,1fr) 62px;gap:8px}}
  `],
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);
  currency = inject(PublicConfig).currency;

  period = signal<'week' | 'month' | 'year'>('month');
  months = signal(8);
  q = signal(''); categoryId = signal(''); sortKey = signal('startAt:false');
  categories = signal<Category[]>([]);
  selectedDay = signal<string | null>(null);
  private monthStart = signal<Date>(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  cal = signal<CalendarItem[]>([]); calLoading = signal(true); calError = signal('');

  overview = new Section<Overview>(() => this.api.get('/analytics/overview'), 'Could not load overview.');
  sales = new Section<TicketSales>(() => this.api.get('/analytics/ticket-sales', { period: this.period() }), 'Could not load ticket sales.');
  revenue = new Section<RevenueSeries>(() => this.api.get('/analytics/revenue', { months: this.months() }), 'Could not load revenue.');
  popular = new Section<Popular[]>(() => this.api.get('/analytics/popular'), 'Could not load popular events.');
  upcoming = new Section<EventDto | null>(() => this.api.get('/analytics/upcoming-event'), 'Could not load the upcoming event.');
  events = new Section<PageDto<EventDto>>(() => {
    const [sort, desc] = this.sortKey().split(':');
    return this.api.get('/events', { size: 6, q: this.q(), categoryId: this.categoryId(), sort, desc: desc === 'true' });
  }, 'Could not load events.');

  private theme = inject(ThemeService);
  // Canvas charts cannot read CSS variables, so the theme-dependent colours are resolved here.
  private dark = computed(() => this.theme.theme() === 'dark');
  private lavender = computed(() => this.dark() ? '#2d2e4d' : '#e4e4f0');
  private navy = computed(() => this.dark() ? '#8d8fc4' : NAVY);

  salesRows = computed(() => {
    const s = this.sales.data(); if (!s) return [];
    return [
      { label: 'Sold', count: s.sold, pct: pct(s.sold, s.total), color: ORANGE, chip: '#FFF0E5', chipText: '#A94709' },
      { label: 'Fully booked', count: s.reserved, pct: pct(s.reserved, s.total), color: this.navy(), chip: '#E8E8F0', chipText: NAVY },
      { label: 'Available', count: s.available, pct: pct(s.available, s.total), color: this.lavender(), chip: '#F2F2F8', chipText: '#6b6b80' },
    ];
  });
  donutData = computed<ChartConfiguration<'doughnut'>['data']>(() => {
    const s = this.sales.data();
    const vals = s ? [s.sold, s.reserved, s.available] : [0, 0, 0];
    return { labels: ['Sold', 'Fully booked', 'Available'], datasets: [{ data: vals.some(v => v) ? vals : [0, 0, 1], backgroundColor: [ORANGE, this.navy(), this.lavender()], borderWidth: 0, hoverOffset: 4 }] };
  });
  donutOptions: ChartConfiguration<'doughnut'>['options'] = { responsive: true, maintainAspectRatio: false, cutout: '74%', plugins: { legend: { display: false } } };

  barData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const r = this.revenue.data(); const pts = r?.points ?? [];
    return { labels: pts.map(p => p.label), datasets: [
      { label: 'Revenue', data: pts.map(p => p.revenue), backgroundColor: ORANGE, borderRadius: 6, borderSkipped: false, maxBarThickness: 18 },
      { label: 'Profit', data: pts.map(p => p.profit), backgroundColor: LIGHT_ORANGE, borderRadius: 6, borderSkipped: false, maxBarThickness: 18 },
    ] };
  });
  barOptions = computed<ChartConfiguration<'bar'>['options']>(() => {
    const cur = this.revenue.data()?.currency ?? this.currency();
    const fmt = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(v);
    return {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { backgroundColor: NAVY, padding: 10, cornerRadius: 8, callbacks: { label: c => ` ${c.dataset.label}: ${fmt(Number(c.parsed.y))}` } } },
      scales: { x: { grid: { display: false }, border: { display: false }, ticks: { color: this.dark() ? '#a3a3b8' : '#666670' } }, y: { beginAtZero: true, grid: { color: this.dark() ? '#2d2e4d' : '#eeeef0' }, border: { display: false }, ticks: { color: this.dark() ? '#a3a3b8' : '#666670', callback: v => fmt(Number(v)), maxTicksLimit: 6 } } },
    };
  });

  eventDays = computed(() => [...new Set(this.cal().filter(i => i.kind === 'EVENT').map(i => dayKey(new Date(i.startAt))))]);
  selectedLabel = computed(() => { const d = this.selectedDay(); return d ? new Date(d + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''; });
  scheduled = computed(() => {
    const sel = this.selectedDay();
    let l = this.cal().filter(i => i.kind === 'EVENT');
    if (sel) l = l.filter(i => dayKey(new Date(i.startAt)) === sel);
    else { const now = Date.now(); const up = l.filter(i => new Date(i.endAt ?? i.startAt).getTime() >= now); l = up.length ? up : l; }
    return l.sort((a, b) => a.startAt.localeCompare(b.startAt)).slice(0, 6);
  });

  ngOnInit() {
    this.overview.load(); this.sales.load(); this.revenue.load(); this.popular.load(); this.upcoming.load(); this.events.load();
    this.api.get<Category[]>('/public/categories').subscribe({ next: c => this.categories.set(c), error: () => undefined });
  }
  barWidth(p: number) { return Math.max(14, Math.min(100, p)); }
  setPeriod(p: string) { this.period.set(p as 'week' | 'month' | 'year'); this.sales.load(); }
  setMonths(n: number) { this.months.set(n); this.revenue.load(); }
  setCat(id: string) { this.categoryId.set(id); this.events.load(); }
  setSort(v: string) { this.sortKey.set(v); this.events.load(); }
  loadEvents() { this.events.load(); }

  loadMonth(start?: Date) {
    if (start) { this.monthStart.set(start); this.selectedDay.set(null); }
    const s = this.monthStart(), e = new Date(s.getFullYear(), s.getMonth() + 1, 1);
    this.calLoading.set(true); this.calError.set('');
    this.api.get<CalendarItem[]>('/calendar', { from: s.toISOString(), to: e.toISOString() }).subscribe({
      next: l => { this.cal.set(l); this.calLoading.set(false); },
      error: er => { this.calError.set(errorMessage(er, 'Could not load the calendar.')); this.calLoading.set(false); },
    });
  }
  selectDay(d: Date) { const k = dayKey(d); this.selectedDay.set(this.selectedDay() === k ? null : k); }
}
