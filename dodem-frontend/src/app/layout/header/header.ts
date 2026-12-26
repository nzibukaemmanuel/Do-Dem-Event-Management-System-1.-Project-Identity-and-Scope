import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, HostListener, computed, inject, input, output, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { ROLE_LABELS } from '../../core/models/roles';
import { AuthService } from '../../core/authentication/auth.service';
import { AppNotification, SearchResults } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { openSse } from '../../core/services/sse-client';
import { IconComponent } from '../../shared/components/icon';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle';

@Component({
  selector: 'dd-header',
  imports: [RouterLink, IconComponent, DatePipe, ThemeToggleComponent],
  template: `
  <header>
    <button class="menu" (click)="toggleMenu.emit()" aria-label="Open menu"><dd-icon name="menu" /></button>
    <div class="title"><h1>{{ title() }}</h1>@if (subtitle()) {<p>{{ subtitle() }}</p>}</div>
    <div class="actions">
      <dd-theme-toggle />
      @if (auth.isStaffSide()) {
        @if (auth.hasRole('ADMIN', 'ORGANIZER')) {
        <div class="search">
          <dd-icon name="search" [size]="16" />
          <input type="search" placeholder="Search anything" [value]="q()" (input)="onSearch($any($event.target).value)" (focus)="showResults.set(true)" aria-label="Search" />
          @if (showResults() && results(); as r) {
            <div class="dd drop-results">
              @if (!r.events.length && !r.bookings.length) {<p class="none">No matches</p>}
              @if (r.events.length) {<h6>Events</h6>@for (e of r.events; track e.id) {<a (click)="go('/app/events/' + e.id)">{{ e.title }}<small>{{ e.subtitle }}</small></a>}}
              @if (r.bookings.length) {<h6>Bookings</h6>@for (b of r.bookings; track b.id) {<a (click)="go('/app/bookings', b.title)">{{ b.title }}<small>{{ b.subtitle }}</small></a>}}
            </div>}
        </div>
        }
        <div class="rel">
          <button class="round" (click)="toggleNotifs($event)" aria-label="Notifications"><dd-icon name="bell" [size]="18" />@if (unread() > 0) {<i class="dot">{{ unread() > 9 ? '9+' : unread() }}</i>}</button>
          @if (notifOpen()) {
            <div class="dd drop-notifs" (click)="$event.stopPropagation()">
              <div class="nh"><strong>Notifications</strong><button (click)="markAll()">Mark all read</button></div>
              @for (n of notifs(); track n.id) {<div class="n" [class.unread]="!n.read" (click)="readOne(n)"><strong>{{ n.title }}</strong>@if (n.body) {<span>{{ n.body }}</span>}<small>{{ n.createdAt | date:'MMM d, h:mm a' }}</small></div>}
              @empty {<p class="none">You're all caught up</p>}
            </div>}
        </div>
        <button class="round" routerLink="/app/settings" aria-label="Settings"><dd-icon name="settings" [size]="18" /></button>
      }
      <div class="rel">
        <button class="user" (click)="toggleMenuDrop($event)" aria-label="Account menu">
          <span class="av">{{ initials() }}</span>
          <span class="who"><strong>{{ auth.user()?.fullName }}</strong><small>{{ roleLabel() }}</small></span>
          <dd-icon name="chevronDown" [size]="14" />
        </button>
        @if (userOpen()) {
          <div class="dd drop-user" (click)="$event.stopPropagation()">
            <a routerLink="/app/settings" (click)="userOpen.set(false)"><dd-icon name="user" [size]="16" />Profile & settings</a>
            <a routerLink="/" (click)="userOpen.set(false)"><dd-icon name="events" [size]="16" />Public site</a>
            <button (click)="auth.logout()"><dd-icon name="logout" [size]="16" />Sign out</button>
          </div>}
      </div>
    </div>
  </header>`,
  styles: [`header{display:flex;align-items:center;gap:16px;background:var(--dd-surface);border-radius:var(--dd-radius);padding:14px 22px;box-shadow:var(--dd-shadow)}
    .menu{display:none;border:0;background:none;color:var(--dd-text);padding:6px}
    .title{flex:1;min-width:0}h1{font-size:20px}.title p{color:var(--dd-text-muted);font-size:12px;margin-top:2px}
    .actions{display:flex;align-items:center;gap:12px}
    .search{position:relative;display:flex;align-items:center;gap:8px;background:var(--dd-bg);border-radius:999px;padding:0 16px;height:42px;width:min(300px,30vw);color:var(--dd-text-muted)}
    .search input{border:0;outline:0;background:transparent;flex:1;min-width:0;font:inherit;color:var(--dd-text)}
    .rel{position:relative}
    .round{position:relative;width:42px;height:42px;border-radius:50%;border:0;background:var(--dd-navy);color:#fff;display:grid;place-items:center}
    .dot{position:absolute;top:-3px;right:-3px;background:var(--dd-primary-strong);color:#fff;border-radius:999px;font-size:10px;font-style:normal;min-width:17px;height:17px;display:grid;place-items:center;padding:0 4px;font-weight:700}
    .user{display:flex;align-items:center;gap:10px;background:none;border:0;padding:0;color:var(--dd-text);text-align:left}
    .av{width:40px;height:40px;border-radius:50%;background:var(--dd-primary-soft);color:var(--dd-primary-text);display:grid;place-items:center;font-weight:700}
    .who{display:flex;flex-direction:column;line-height:1.2}.who small{color:var(--dd-text-muted);font-size:11px}
    .dd{position:absolute;right:0;top:calc(100% + 10px);background:var(--dd-surface);border-radius:14px;box-shadow:0 12px 40px rgba(23,24,45,.18);z-index:50;overflow:hidden}
    .drop-results{left:0;right:auto;width:min(360px,90vw);padding:8px 0;max-height:60vh;overflow:auto}
    .drop-results h6{padding:8px 16px 2px;color:var(--dd-text-muted);font-size:11px;text-transform:uppercase}
    .drop-results a{display:flex;flex-direction:column;padding:8px 16px;cursor:pointer}.drop-results a:hover{background:var(--dd-bg)}
    small{color:var(--dd-text-muted);font-size:12px}.none{padding:16px;color:var(--dd-text-muted);text-align:center}
    .drop-notifs{width:min(360px,92vw);max-height:70vh;overflow:auto}.nh{display:flex;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--dd-border)}
    .nh button{background:none;border:0;color:var(--dd-primary-text);font-weight:600}
    .n{display:flex;flex-direction:column;gap:2px;padding:12px 16px;border-bottom:1px solid var(--dd-border);cursor:pointer;font-size:13px}.n.unread{background:var(--dd-primary-soft)}
    .drop-user{width:210px;padding:6px}.drop-user a,.drop-user button{display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;border:0;background:none;border-radius:8px;text-align:left;font:inherit;color:var(--dd-text)}
    .drop-user a:hover,.drop-user button:hover{background:var(--dd-bg)}
    @media (max-width:1100px){.menu{display:block}}
    @media (max-width:700px){.who,.search{display:none}header{padding:12px 14px}.user dd-icon{display:none}}`],
})
export class HeaderComponent {
  auth = inject(AuthService);
  private api = inject(ApiService);
  private router = inject(Router);
  private host = inject(ElementRef);
  title = input('');
  subtitle = input('');
  toggleMenu = output<void>();

  q = signal('');
  results = signal<SearchResults | null>(null);
  showResults = signal(false);
  notifOpen = signal(false);
  userOpen = signal(false);
  notifs = signal<AppNotification[]>([]);
  unread = signal(0);
  private search$ = new Subject<string>();
  initials = computed(() => (this.auth.user()?.fullName ?? '?').split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase());
  roleLabel = computed(() => { const r = this.auth.role(); return r ? ROLE_LABELS[r] : ''; });

  constructor() {
    this.search$.pipe(debounceTime(250), distinctUntilChanged(),
      switchMap(t => (t.trim().length >= 2 ? this.api.get<SearchResults>('/search', { q: t }) : of(null)))).subscribe({ next: r => this.results.set(r), error: () => this.results.set(null) });
    if (this.auth.isStaffSide()) {
      this.loadUnread();
      // live updates over server-sent events; the slow poll only covers a dropped connection
      let live = false;
      const refresh = () => { this.loadUnread(); if (this.notifOpen()) this.loadList(); };
      const sse = openSse('/api/notifications/stream', () => this.auth.accessToken,
        (event) => { if (event === 'notification') refresh(); },
        (connected) => { if (connected && !live) refresh(); live = connected; });
      const t = setInterval(() => { if (!live && document.visibilityState === 'visible') refresh(); }, 30_000);
      inject(DestroyRef).onDestroy(() => { clearInterval(t); sse.close(); });
    }
  }

  onSearch(v: string) { this.q.set(v); this.showResults.set(true); this.search$.next(v); }
  go(url: string, q?: string) { this.showResults.set(false); this.q.set(''); this.results.set(null); this.router.navigate([url], q ? { queryParams: { q } } : {}); }

  loadUnread() { this.api.get<{ count: number }>('/notifications/unread-count').subscribe({ next: r => this.unread.set(r.count), error: () => undefined }); }
  toggleNotifs(e: Event) {
    e.stopPropagation(); this.userOpen.set(false);
    this.notifOpen.update(v => !v);
    if (this.notifOpen()) this.loadList();
  }
  loadList() { this.api.get<AppNotification[]>('/notifications', { size: 15 }).subscribe(l => this.notifs.set(l)); }
  toggleMenuDrop(e: Event) { e.stopPropagation(); this.notifOpen.set(false); this.userOpen.update(v => !v); }
  readOne(n: AppNotification) {
    if (n.read) return;
    this.api.post('/notifications/' + n.id + '/read').subscribe(() => { n.read = true; this.unread.update(u => Math.max(0, u - 1)); });
  }
  markAll() { this.api.post('/notifications/read-all').subscribe(() => { this.notifs.update(l => l.map(n => ({ ...n, read: true }))); this.unread.set(0); }); }

  @HostListener('document:click', ['$event']) close(e: Event) {
    if (!this.host.nativeElement.contains(e.target) || !(e.target as HTMLElement).closest('.search')) this.showResults.set(false);
    this.notifOpen.set(false); this.userOpen.set(false);
  }
}
