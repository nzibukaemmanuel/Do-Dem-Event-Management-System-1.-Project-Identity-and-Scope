import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { PageDto, TicketDto } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { BadgeComponent, EmptyStateComponent, LoadingComponent, PaginationComponent, SearchInputComponent } from '../../shared/components/ui';

/** Searchable attendee roster of an event; staff can check a ticket in by its code. */
@Component({
  selector: 'dd-attendee-list',
  imports: [BadgeComponent, EmptyStateComponent, LoadingComponent, PaginationComponent, SearchInputComponent],
  template: `
  <dd-search-input placeholder="Search name, email, code or booking" (search)="q=$event; page.set(0); load()"/>
  @if (error()) {<div class="err-box" style="margin-top:12px">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  @if (loading()) {<dd-loading/>}
  @else if (!rows().length) {<dd-empty icon="users" title="No attendees found" text="No tickets match your search."/>}
  @else {
    <ul class="l">@for (t of rows(); track t.id) {
      <li><div class="who"><strong>{{ t.attendeeName }}</strong><span class="sub">{{ t.ticketTypeName }} · {{ t.bookingReference }} · <code>{{ t.code }}</code></span></div>
        <dd-badge [value]="t.status"/>
        @if (t.status === 'VALID') {<button class="btn ghost" [disabled]="busy()" (click)="checkIn.emit(t.code)">Check in</button>}</li>}</ul>
    <dd-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="page.set($event); load()"/>
  }`,
  styles: [PAGE_CSS, `.l{list-style:none;margin:12px 0 0;padding:0}.l li{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--dd-border);flex-wrap:wrap}
    .who{flex:1 1 200px;display:flex;flex-direction:column;min-width:0;overflow-wrap:anywhere}code{font-size:11px}`],
})
export class AttendeeListComponent {
  private api = inject(ApiService); private toast = inject(ToastService);
  eventId = input.required<number>(); refreshKey = input(0); busy = input(false);
  checkIn = output<string>();
  q = ''; rows = signal<TicketDto[]>([]); page = signal(0); totalPages = signal(0); loading = signal(true); error = signal('');

  constructor() {
    let prev: number | null = null;
    effect(() => {
      const id = this.eventId(); this.refreshKey();
      untracked(() => { if (id !== prev) { prev = id; this.page.set(0); } this.load(); });
    });
  }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<PageDto<TicketDto>>(`/events/${this.eventId()}/attendees`, { q: this.q, page: this.page(), size: 8 }).subscribe({
      next: p => { this.rows.set(p.content); this.totalPages.set(p.totalPages); this.loading.set(false); },
      error: e => { this.loading.set(false); this.error.set(errorMessage(e)); this.toast.error(errorMessage(e)); },
    });
  }
}
