import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { errorMessage } from '../../core/services/error.util';
import { Category, EventDto, PageDto } from '../../core/models/api.models';
import { IconComponent } from '../../shared/components/icon';
import { EmptyStateComponent, EventCardComponent, LoadingComponent, PaginationComponent } from '../../shared/components/ui';

@Component({
  selector: 'dd-discovery',
  imports: [FormsModule, IconComponent, EventCardComponent, PaginationComponent, EmptyStateComponent, LoadingComponent],
  template: `
  <section class="hero"><div class="in">
    <h1>Find your next unforgettable event</h1>
    <p>Concerts, conferences, workshops and more. Book tickets in minutes.</p>
    <form class="search" (ngSubmit)="apply()" role="search">
      <dd-icon name="search" [size]="20"/>
      <input name="q" [(ngModel)]="q" placeholder="Search events by name or keyword" aria-label="Search events" />
      <button class="dd-btn" type="submit">Search</button>
    </form>
  </div></section>

  <div class="page">
    <div class="chips" role="group" aria-label="Categories">
      <button type="button" class="chip" [class.on]="!categoryId" (click)="setCategory(0)">All</button>
      @for (c of categories(); track c.id) {<button type="button" class="chip" [class.on]="categoryId===c.id" (click)="setCategory(c.id)">{{ c.name }}</button>}
    </div>

    <form class="filters dd-card" (ngSubmit)="apply()">
      <label>Location<input name="loc" [(ngModel)]="location" placeholder="City or venue" /></label>
      <label>Date<input name="date" type="date" [(ngModel)]="date" /></label>
      <label>Sort by<select name="sort" [(ngModel)]="sort" (ngModelChange)="apply()"><option value="date">Date</option><option value="popularity">Popularity</option></select></label>
      <div class="btns"><button class="dd-btn" type="submit">Apply</button><button class="dd-btn dd-btn--ghost" type="button" (click)="reset()">Reset</button></div>
    </form>

    @if (showFeatured()) {
      <h2>Featured events</h2>
      @if (featured().length) {<div class="grid">@for (e of featured(); track e.id) {<dd-event-card [event]="e" [link]="['/events', e.id]" [showPrice]="true" [currency]="currency()"/>}</div>}
      @else {<p class="muted">No featured events right now.</p>}
    }

    <h2>{{ hasFilters() ? 'Search results' : 'Upcoming events' }} @if (!loading() && !error()) {<small>({{ total() }})</small>}</h2>
    @if (loading()) {<dd-loading/>}
    @else if (error()) {<div class="dd-card err" role="alert">{{ error() }} <button class="dd-btn dd-btn--ghost" (click)="load()">Try again</button></div>}
    @else if (!events().length) {<dd-empty icon="events" title="No events found" text="Try different keywords or clear your filters."><button class="dd-btn" (click)="reset()">Clear filters</button></dd-empty>}
    @else {
      <div class="grid">@for (e of events(); track e.id) {<dd-event-card [event]="e" [link]="['/events', e.id]" [showPrice]="true" [currency]="currency()"/>}</div>
      <dd-pagination [page]="page" [totalPages]="totalPages()" (pageChange)="goPage($event)"/>
    }
  </div>`,
  styles: [`
    .hero{background:linear-gradient(135deg,var(--dd-navy),#2c2d52);color:#fff;padding:56px 20px 64px}
    .in{max-width:760px;margin:0 auto;text-align:center}h1{font-size:clamp(26px,5vw,40px);line-height:1.15}
    .hero p{color:var(--dd-track);margin:12px 0 26px;font-size:16px}
    .search{display:flex;align-items:center;gap:10px;background:var(--dd-surface);border-radius:999px;padding:6px 6px 6px 18px;color:var(--dd-text-muted)}
    .search input{flex:1;min-width:0;border:0;outline:0;font:inherit;font-size:15px;color:var(--dd-text);min-height:40px}
    .page{max-width:1180px;margin:0 auto;padding:24px 20px}
    .chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px}
    .chip{border:1px solid var(--dd-border);background:var(--dd-surface);border-radius:999px;padding:8px 16px;min-height:40px;font-weight:500}
    .chip.on{background:var(--dd-primary-strong);border-color:var(--dd-primary-strong);color:#fff}
    .filters{display:grid;grid-template-columns:repeat(3,1fr) auto;gap:14px;align-items:end;margin-bottom:28px}
    label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--dd-text-muted);font-weight:500}
    label input,label select{border:1px solid var(--dd-border);border-radius:10px;padding:9px 12px;font:inherit;color:var(--dd-text);min-height:40px;background:var(--dd-surface);min-width:0}
    .btns{display:flex;gap:8px}
    h2{font-size:20px;margin:26px 0 14px}h2 small{color:var(--dd-text-muted);font-weight:400;font-size:14px}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:20px}
    .muted{color:var(--dd-text-muted)}.err{color:var(--dd-danger-text);display:flex;gap:12px;align-items:center;flex-wrap:wrap}
    @media(max-width:820px){.filters{grid-template-columns:1fr 1fr}.btns{grid-column:1/-1}}
    @media(max-width:520px){.filters{grid-template-columns:1fr}.hero{padding:40px 16px 44px}.search .dd-btn{padding:10px 14px}}`],
})
export class DiscoveryComponent implements OnInit {
  private api = inject(ApiService); private toast = inject(ToastService);
  private route = inject(ActivatedRoute); private router = inject(Router);

  q = ''; location = ''; date = ''; sort = 'date'; categoryId = 0; page = 0;
  categories = signal<Category[]>([]); events = signal<EventDto[]>([]); featured = signal<EventDto[]>([]);
  total = signal(0); totalPages = signal(0); loading = signal(true); error = signal(''); currency = signal('USD');

  hasFilters = () => !!(this.q || this.location || this.date || this.categoryId);
  showFeatured = () => !this.hasFilters() && this.featured().length > 0;

  ngOnInit() {
    const p = this.route.snapshot.queryParamMap;
    this.q = p.get('q') ?? ''; this.location = p.get('location') ?? ''; this.date = p.get('date') ?? '';
    this.sort = p.get('sort') === 'popularity' ? 'popularity' : 'date'; this.categoryId = Number(p.get('category')) || 0; this.page = Number(p.get('page')) || 0;
    this.api.get<Category[]>('/public/categories').subscribe({ next: c => this.categories.set(c), error: () => undefined });
    this.api.get<{ currency: string }>('/public/config').subscribe({ next: c => this.currency.set(c.currency), error: () => undefined });
    this.api.get<PageDto<EventDto>>('/public/events', { featured: true, size: 4 }).subscribe({ next: r => this.featured.set(r.content), error: () => undefined });
    this.load();
  }

  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<PageDto<EventDto>>('/public/events', {
      q: this.q.trim(), location: this.location.trim(), date: this.date, categoryId: this.categoryId || undefined, sort: this.sort, page: this.page, size: 12,
    }).subscribe({
      next: r => { this.events.set(r.content); this.total.set(r.totalElements); this.totalPages.set(r.totalPages); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e, 'Could not load events.')); this.toast.error(this.error()); this.loading.set(false); },
    });
  }

  apply() { this.page = 0; this.sync(); this.load(); }
  setCategory(id: number) { this.categoryId = id; this.apply(); }
  goPage(p: number) { this.page = p; this.sync(); this.load(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  reset() { this.q = this.location = this.date = ''; this.sort = 'date'; this.categoryId = 0; this.apply(); }
  private sync() {
    this.router.navigate([], { relativeTo: this.route, replaceUrl: true, queryParams: {
      q: this.q.trim() || null, location: this.location.trim() || null, date: this.date || null, sort: this.sort === 'date' ? null : this.sort,
      category: this.categoryId || null, page: this.page || null } });
  }
}
