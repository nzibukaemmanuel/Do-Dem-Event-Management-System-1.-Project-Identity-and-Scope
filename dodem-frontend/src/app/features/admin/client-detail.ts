import { Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/authentication/auth.service';
import { Client, ClientEvent } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { BadgeComponent, EmptyStateComponent, LoadingComponent } from '../../shared/components/ui';
import { ZonedDatePipe } from '../../shared/pipes/zoned-date.pipe';

/** Admin view of one organizer: their events, each event's team and who works which activity. */
@Component({
  selector: 'dd-client-detail',
  imports: [RouterLink, ZonedDatePipe, BadgeComponent, EmptyStateComponent, LoadingComponent],
  template: `
  <a class="btn plain" routerLink="/app/admin/clients">Back to clients</a>
  @if (loading()) {<dd-loading/>}
  @else if (error()) {<div class="err-box" role="alert">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  @else {
    @if (client(); as c) {<div class="card"><h2>{{ c.companyName }}</h2><div class="sub">{{ c.contactName }} · {{ c.email }}@if (c.phone) { · {{ c.phone }}}</div></div>}
    @if (!events().length) {<div class="card"><dd-empty icon="calendar" title="No events yet" text="This organizer has not created an event."/></div>}
    @for (e of events(); track e.id) {
      <section class="card">
        <div class="head"><div><h3>@if (canOpen()) {<a [routerLink]="['/app/events', e.id]">{{ e.title }}</a>} @else {{{ e.title }}} <dd-badge [value]="e.lifecycle"/></h3>
            <div class="sub">{{ e.startAt | zdate:'EEE, MMM d, y · h:mm a':e.timezone }}@if (e.location) { · {{ e.location }}}</div></div>
          @if (canOpen()) {<a class="btn ghost" [routerLink]="['/app/events', e.id]" [attr.aria-label]="'Manage ' + e.title">Open event</a>}</div>
        <h4>Event team</h4>
        @if (!e.team.length) {<p class="sub">No team members yet.</p>}
        <ul>@for (s of e.team; track s.userId) {<li><strong>{{ s.fullName }}</strong> <span class="sub">{{ s.email }}</span></li>}</ul>
        <h4>Activities</h4>
        @if (!e.activities.length) {<p class="sub">No activities scheduled.</p>}
        <ul>@for (a of e.activities; track a.id) {<li><strong>{{ a.title }}</strong> <span class="sub">{{ a.startsAt | zdate:'MMM d, h:mm a':e.timezone }}</span>
          <div class="sub">@if (!a.team.length) {No one assigned} @for (s of a.team; track s.userId; let last = $last) {{{ s.fullName }}{{ last ? '' : ', ' }}}</div></li>}</ul>
      </section>
    }
  }`,
  styles: [PAGE_CSS, `:host{display:flex;flex-direction:column;gap:14px;align-items:stretch}:host>a{align-self:flex-start}
    .head{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}h3{display:flex;gap:8px;align-items:center;flex-wrap:wrap}h4{margin:14px 0 6px;font-size:13px}
    ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}li{overflow-wrap:anywhere}p{margin:0}`],
})
export class ClientDetailComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  canOpen = () => this.auth.hasRole('ADMIN');
  userId = input.required<string>();
  client = signal<Client | null>(null);
  events = signal<ClientEvent[]>([]);
  loading = signal(true); error = signal('');

  ngOnInit() { this.load(); }
  load() {
    this.loading.set(true); this.error.set('');
    const fail = (e: unknown) => { this.error.set(errorMessage(e)); this.loading.set(false); };
    this.api.get<Client>(`/admin/clients/${this.userId()}`).subscribe({ next: c => this.client.set(c), error: fail });
    this.api.get<ClientEvent[]>(`/admin/clients/${this.userId()}/events`).subscribe({
      next: l => { this.events.set(l); this.loading.set(false); }, error: fail,
    });
  }
}
