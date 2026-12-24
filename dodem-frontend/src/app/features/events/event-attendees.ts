import { Component, OnInit, inject, input, signal } from '@angular/core';
import { PageDto, TicketDto } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { BadgeComponent, EmptyStateComponent, LoadingComponent, PaginationComponent, SearchInputComponent } from '../../shared/components/ui';

/** Attendee roster (one row per issued ticket) with search and pagination. */
@Component({
  selector: 'dd-event-attendees',
  imports: [BadgeComponent, EmptyStateComponent, LoadingComponent, PaginationComponent, SearchInputComponent],
  template: `
  <div class="bar"><dd-search-input placeholder="Search name, email or ticket code" (search)="q.set($event); load(0)"/></div>
  @if (loading() && !data()) {<dd-loading/>}
  @else if (error()) {<div class="err" role="alert">{{ error() }} <button class="dd-btn dd-btn--ghost" (click)="load()">Retry</button></div>}
  @else if (data(); as d) {
    @if (!d.content.length) {<dd-empty icon="users" title="No attendees found" [text]="q() ? 'No one matches your search.' : 'Attendees appear here once tickets are booked.'"/>}
    @else {
      <div class="tw" [class.busy]="loading()"><table>
        <thead><tr><th>Attendee</th><th>Ticket</th><th>Booking</th><th>Status</th></tr></thead>
        <tbody>@for (t of d.content; track t.id) {<tr>
          <td data-l="Attendee"><strong>{{ t.attendeeName }}</strong><small>{{ t.attendeeEmail }}</small></td>
          <td data-l="Ticket">{{ t.ticketTypeName }}<small>{{ t.code }}</small></td>
          <td data-l="Booking">{{ t.bookingReference }}</td>
          <td data-l="Status"><dd-badge [value]="t.status"/></td></tr>}</tbody></table></div>
      <dd-pagination [page]="d.page" [totalPages]="d.totalPages" (pageChange)="load($event)"/>
      <p class="cnt">{{ d.totalElements }} attendee{{ d.totalElements === 1 ? '' : 's' }}</p>
    }
  }`,
  styles: [`
    .bar{max-width:360px;margin-bottom:14px}.err{color:var(--dd-danger-text);padding:20px;text-align:center}.tw{overflow-x:auto}.tw.busy{opacity:.6}
    table{width:100%;border-collapse:collapse;min-width:560px}th{text-align:left;font-size:12px;color:var(--dd-text-muted);padding:8px 10px;border-bottom:1px solid var(--dd-border)}
    td{padding:10px;border-bottom:1px solid var(--dd-border);vertical-align:middle;overflow-wrap:anywhere}small{display:block;color:var(--dd-text-muted);font-size:12px}.cnt{text-align:center;color:var(--dd-text-muted);margin:0}
    @media (max-width:640px){.tw{overflow:visible}table,thead,tbody,tr,td{display:block;min-width:0;width:100%}thead{display:none}tr{border:1px solid var(--dd-border);border-radius:12px;padding:8px;margin-bottom:10px}
      td{border:0;padding:4px;display:flex;justify-content:space-between;gap:10px;text-align:right}td::before{content:attr(data-l);color:var(--dd-text-muted);font-size:12px;text-align:left}}
  `],
})
export class EventAttendeesComponent implements OnInit {
  private api = inject(ApiService);
  eventId = input.required<number>();
  data = signal<PageDto<TicketDto> | null>(null);
  loading = signal(false); error = signal(''); q = signal('');
  private page = 0;
  ngOnInit() { this.load(0); }
  load(page = this.page) {
    this.page = page; this.loading.set(true); this.error.set('');
    this.api.get<PageDto<TicketDto>>(`/events/${this.eventId()}/attendees`, { q: this.q(), page, size: 15 }).subscribe({
      next: d => { this.data.set(d); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e, 'Could not load attendees.')); this.loading.set(false); },
    });
  }
}
