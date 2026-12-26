import { AuthService } from '../../core/authentication/auth.service';
import { ACCESS } from '../../core/models/roles';
import { ZonedDatePipe } from '../../shared/pipes/zoned-date.pipe';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Category, EventDto, PageDto } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { BadgeComponent, EmptyStateComponent, LoadingComponent, PaginationComponent, SearchInputComponent } from '../../shared/components/ui';
import { IconComponent } from '../../shared/components/icon';
import { CancelEventModalComponent } from './cancel-event-modal';
import { EventActions, STATUS_FILTERS } from './event-helpers';

@Component({
  selector: 'dd-event-list',
  imports: [ZonedDatePipe, RouterLink, BadgeComponent, EmptyStateComponent, LoadingComponent, PaginationComponent, SearchInputComponent, IconComponent, CancelEventModalComponent],
  template: `
  <section class="dd-card">
    <div class="bar">
      <dd-search-input placeholder="Search events" [value]="q()" (search)="q.set($event); reload(0)" />
      <select aria-label="Filter by status" (change)="status.set($any($event.target).value); reload(0)">
        <option value="">All statuses</option>
        @for (s of statuses; track s) {<option [value]="s" [selected]="status()===s">{{ s.charAt(0) + s.slice(1).toLowerCase() }}</option>}
      </select>
      <select aria-label="Filter by category" (change)="categoryId.set($any($event.target).value); reload(0)">
        <option value="">All categories</option>
        @for (c of categories(); track c.id) {<option [value]="c.id">{{ c.name }}</option>}
      </select>
      <select aria-label="Sort by" (change)="sort.set($any($event.target).value); reload(0)">
        <option value="startAt">Sort: Date</option><option value="title">Sort: Title</option>
        <option value="createdAt">Sort: Created</option><option value="capacity">Sort: Capacity</option>
      </select>
      <button type="button" class="dir" (click)="desc.set(!desc()); reload(0)" [attr.aria-label]="desc() ? 'Descending' : 'Ascending'">{{ desc() ? 'Desc' : 'Asc' }}</button>
      @if (can.own) {<a class="dd-btn create" routerLink="/app/events/new"><dd-icon name="plus" [size]="16"/> Create event</a>}
    </div>

    @if (loading() && !data()) {<dd-loading/>}
    @else if (error()) {<div class="err" role="alert">{{ error() }} <button class="dd-btn dd-btn--ghost" (click)="reload()">Retry</button></div>}
    @else if (data(); as d) {
      @if (!d.content.length) {
        <dd-empty icon="events" title="No events found" text="Try changing the filters, or create your first event.">
          @if (can.own) {<a class="dd-btn" routerLink="/app/events/new">Create event</a>}</dd-empty>
      } @else {
        <div class="tw" [class.busy]="loading()">
          <table>
            <thead><tr><th>Event</th><th>Date</th><th>Status</th><th>Tickets</th><th class="ac">Actions</th></tr></thead>
            <tbody>
              @for (e of d.content; track e.id) {
                <tr>
                  <td data-l="Event"><a class="ev" [routerLink]="['/app/events', e.id]">
                    <span class="th" [style.background-image]="e.bannerUrl ? 'url(' + e.bannerUrl + ')' : 'none'"></span>
                    <span><strong>{{ e.title }}</strong><small>{{ e.categoryName }}{{ e.location ? ' · ' + e.location : '' }}</small></span></a></td>
                  <td data-l="Date">{{ e.startAt | zdate:'MMM d, y':e.timezone }}<small>{{ e.startAt | zdate:'h:mm a':e.timezone }}</small></td>
                  <td data-l="Status"><dd-badge [value]="e.lifecycle"/></td>
                  <td data-l="Tickets"><div class="pr"><div class="bar2"><i [style.width.%]="pct(e)"></i></div><small>{{ e.ticketsSold }} / {{ e.capacity }} sold</small></div></td>
                  <td class="ac" data-l="Actions">
                    <div class="acts">
                      <a class="ib" [routerLink]="['/app/events', e.id]" title="View" aria-label="View event"><dd-icon name="eye" [size]="16"/></a>
                      @if (can.manage) {<a class="ib" [routerLink]="['/app/events', e.id, 'edit']" title="Edit" aria-label="Edit event"><dd-icon name="edit" [size]="16"/></a>}
                      @if (can.manage || can.feature) {<div class="rel">
                        <button type="button" class="ib" (click)="toggleMenu(e.id, $event)" aria-label="More actions" aria-haspopup="menu" [attr.aria-expanded]="menu()===e.id"><dd-icon name="more" [size]="16"/></button>
                        @if (menu() === e.id) {
                          <div class="menu" role="menu">
                            @if (can.feature) {<button role="menuitem" (click)="feature(e)">{{ e.featured ? 'Remove from featured' : 'Feature' }}</button>}
                            @if (can.manage && e.status === 'DRAFT') {<button role="menuitem" (click)="publish(e)">Publish</button>}
                            @if (can.manage && e.status === 'PUBLISHED' && e.lifecycle === 'UPCOMING') {<button role="menuitem" (click)="unpublish(e)">Unpublish</button>}
                            @if (can.own) {<button role="menuitem" (click)="duplicate(e)">Duplicate</button>}
                            @if (can.own && e.lifecycle !== 'CANCELLED' && e.lifecycle !== 'COMPLETED') {<button role="menuitem" (click)="cancelTarget.set(e); menu.set(null)">Cancel event</button>}
                            @if (can.own && e.ticketsSold === 0) {<button role="menuitem" class="danger" (click)="remove(e)">Delete</button>}
                          </div>}
                      </div>}
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <dd-pagination [page]="d.page" [totalPages]="d.totalPages" (pageChange)="reload($event)"/>
        <p class="cnt">{{ d.totalElements }} event{{ d.totalElements === 1 ? '' : 's' }}</p>
      }
    }
  </section>
  <dd-cancel-event-modal [open]="!!cancelTarget()" [eventTitle]="cancelTarget()?.title ?? ''" (closed)="cancelTarget.set(null)" (confirmed)="doCancel($event)"/>`,
  styles: [`
    :host{display:block}.bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:16px}
    .bar dd-search-input{flex:1 1 220px;min-width:180px}
    select,.dir{height:40px;border:1px solid var(--dd-border);border-radius:999px;padding:0 14px;background:var(--dd-surface);font:inherit;color:var(--dd-text);min-width:0}
    .dir{cursor:pointer}.create{display:inline-flex;align-items:center;gap:6px;margin-left:auto}
    .tw{overflow-x:auto}.tw.busy{opacity:.6}table{width:100%;border-collapse:collapse;min-width:720px}
    th{text-align:left;font-size:12px;color:var(--dd-text-muted);font-weight:600;padding:8px 10px;border-bottom:1px solid var(--dd-border)}
    td{padding:12px 10px;border-bottom:1px solid var(--dd-border);vertical-align:middle}td small{display:block;color:var(--dd-text-muted);font-size:12px}
    .ac{text-align:right}.ev{display:flex;gap:12px;align-items:center;min-width:0}.ev strong{display:block}
    .th{width:48px;height:48px;border-radius:10px;background:linear-gradient(135deg,#f47b32,#17182d) center/cover;flex:none}
    .pr{min-width:130px}.bar2{height:6px;background:var(--dd-track);border-radius:99px;overflow:hidden;margin-bottom:4px}.bar2 i{display:block;height:100%;background:var(--dd-primary);border-radius:99px}
    .acts{display:inline-flex;gap:6px;justify-content:flex-end}.ib{width:40px;height:40px;border-radius:50%;border:1px solid var(--dd-border);background:var(--dd-surface);display:grid;place-items:center;color:var(--dd-text)}
    .ib:hover{background:var(--dd-primary-soft);color:var(--dd-primary-text)}.rel{position:relative}
    .menu{position:absolute;right:0;top:44px;background:var(--dd-surface);border-radius:12px;box-shadow:0 8px 30px rgba(23,24,45,.18);min-width:170px;z-index:20;padding:6px;text-align:left}
    .menu button{display:block;width:100%;text-align:left;border:0;background:none;padding:10px 12px;border-radius:8px;min-height:40px}.menu button:hover{background:var(--dd-primary-soft)}
    .menu .danger{color:var(--dd-danger-text)}.err{padding:24px;text-align:center;color:var(--dd-danger-text);display:flex;gap:12px;justify-content:center;align-items:center;flex-wrap:wrap}
    .cnt{text-align:center;color:var(--dd-text-muted);margin:0}
    @media (max-width:760px){.create{margin-left:0;width:100%;justify-content:center}.tw{overflow:visible}table,thead,tbody,tr,td{display:block;min-width:0;width:100%}thead{display:none}
      tr{border:1px solid var(--dd-border);border-radius:14px;padding:10px;margin-bottom:12px}td{border:0;padding:6px 4px;display:flex;justify-content:space-between;gap:12px;align-items:center;text-align:right}
      td::before{content:attr(data-l);color:var(--dd-text-muted);font-size:12px;text-align:left}td[data-l=Event]::before{display:none}td[data-l=Event]{text-align:left}.ac{justify-content:space-between}}
  `],
  host: { '(document:click)': 'menu.set(null)' },
})
export class EventListComponent implements OnInit {
  private api = inject(ApiService);
  private actions = inject(EventActions);
  private auth = inject(AuthService);
  can = { own: this.auth.hasRole(...ACCESS.eventOwn), manage: this.auth.hasRole(...ACCESS.eventManage), feature: this.auth.hasRole(...ACCESS.eventFeature) };
  statuses = STATUS_FILTERS;
  data = signal<PageDto<EventDto> | null>(null);
  categories = signal<Category[]>([]);
  loading = signal(false); error = signal('');
  q = signal(''); status = signal(''); categoryId = signal(''); sort = signal('startAt'); desc = signal(false);
  menu = signal<number | null>(null);
  cancelTarget = signal<EventDto | null>(null);
  private page = 0;

  ngOnInit() {
    this.api.get<Category[]>('/public/categories').subscribe({ next: c => this.categories.set(c), error: () => undefined });
    this.reload(0);
  }
  pct(e: EventDto) { return e.capacity ? Math.min(100, Math.round((e.ticketsSold / e.capacity) * 100)) : 0; }
  toggleMenu(id: number, ev: Event) { ev.stopPropagation(); this.menu.set(this.menu() === id ? null : id); }

  reload(page = this.page) {
    this.page = page; this.loading.set(true); this.error.set('');
    this.api.get<PageDto<EventDto>>('/events', {
      q: this.q(), status: this.status(), categoryId: this.categoryId(), sort: this.sort(), desc: this.desc(), page, size: 10,
    }).subscribe({
      next: d => { this.data.set(d); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e, 'Could not load events.')); this.loading.set(false); },
    });
  }
  async feature(e: EventDto) { this.menu.set(null); if (await this.actions.feature(e)) this.reload(); }
  async publish(e: EventDto) { this.menu.set(null); if (await this.actions.publish(e)) this.reload(); }
  async unpublish(e: EventDto) { this.menu.set(null); if (await this.actions.unpublish(e)) this.reload(); }
  async duplicate(e: EventDto) { this.menu.set(null); const c = await this.actions.duplicate(e); if (c) { this.reload(); } }
  async remove(e: EventDto) { this.menu.set(null); if (await this.actions.remove(e)) this.reload(this.data()?.content.length === 1 && this.page > 0 ? this.page - 1 : this.page); }
  async doCancel(reason: string) {
    const e = this.cancelTarget(); if (!e) return;
    this.cancelTarget.set(null);
    if (await this.actions.cancel(e, reason)) this.reload();
  }
}
