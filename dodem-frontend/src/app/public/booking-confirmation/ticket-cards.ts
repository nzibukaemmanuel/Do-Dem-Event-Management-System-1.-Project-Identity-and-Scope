import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { TicketDto } from '../../core/models/api.models';
import { BadgeComponent, QrComponent } from '../../shared/components/ui';

/** Printable grid of ticket cards with QR codes. Shared by the confirmation page and the account booking detail. */
@Component({
  selector: 'dd-ticket-cards',
  imports: [DatePipe, BadgeComponent, QrComponent],
  template: `<div class="tickets">@for (t of tickets(); track t.id) {
    <article class="tk" [class.dim]="t.status==='CANCELLED'">
      <dd-qr [code]="t.code" [size]="130"/>
      <div class="i"><strong>{{ t.eventTitle }}</strong>
        <span>{{ t.ticketTypeName }}</span><span>{{ t.attendeeName }}</span>
        <small>{{ t.eventStart | date:'EEE, MMM d, y · h:mm a' }}</small>
        @if (t.location) {<small>{{ t.location }}</small>}
        <code>{{ t.code }}</code><dd-badge [value]="t.status"/></div>
    </article>}</div>`,
  styles: [`.tickets{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px}
    .tk{display:flex;gap:14px;align-items:center;border:2px dashed var(--dd-border);border-radius:14px;padding:12px;background:var(--dd-surface);break-inside:avoid}
    .tk.dim{opacity:.55}.i{display:flex;flex-direction:column;gap:3px;min-width:0;align-items:flex-start}small{color:var(--dd-text-muted)}
    code{font-size:12px;background:var(--dd-surface-2);padding:2px 6px;border-radius:6px;word-break:break-all}
    @media(max-width:420px){.tickets{grid-template-columns:1fr}.tk{flex-direction:column;text-align:center}.i{align-items:center}}`],
})
export class TicketCardsComponent { tickets = input.required<TicketDto[]>(); }
