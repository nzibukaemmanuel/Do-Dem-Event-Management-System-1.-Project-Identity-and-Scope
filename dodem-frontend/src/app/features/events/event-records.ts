import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { Booking, Feedback, GalleryImage, PageDto } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { BadgeComponent, EmptyStateComponent, LoadingComponent, PaginationComponent } from '../../shared/components/ui';
import { MoneyPipe } from '../../shared/pipes/money.pipe';

/** Read-only bookings, feedback or photos of one event. Managing them stays on their own pages. */
@Component({
  selector: 'dd-event-records',
  imports: [DatePipe, MoneyPipe, BadgeComponent, EmptyStateComponent, LoadingComponent, PaginationComponent],
  template: `
  @if (loading()) {<dd-loading/>}
  @else if (error()) {<div class="err-box" role="alert">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  @else if (kind() === 'bookings') {
    @if (!bookings().length) {<dd-empty icon="bookings" title="No bookings yet" text="Orders for this event will show here."/>}
    @else {<div class="scroll"><table class="tbl"><thead><tr><th>Reference</th><th>Customer</th><th>Email</th><th class="num">Tickets</th><th class="num">Total</th><th>Status</th><th>Payment</th></tr></thead><tbody>
      @for (b of bookings(); track b.id) {<tr><td>{{ b.reference }}<div class="sub">{{ b.createdAt | date:'MMM d, y' }}</div></td><td>{{ b.customerName }}</td><td>{{ b.customerEmail }}</td>
        <td class="num">{{ b.ticketCount }}</td><td class="num">{{ b.totalAmount | money:b.currency }}</td><td><dd-badge [value]="b.status"/></td><td><dd-badge [value]="b.paymentStatus"/></td></tr>}
    </tbody></table></div>}
  } @else if (kind() === 'feedback') {
    @if (!feedback().length) {<dd-empty icon="feedback" title="No feedback yet" text="Reviews from attendees will show here."/>}
    @else {<ul>@for (f of feedback(); track f.id) {<li><strong>{{ f.customerName }}</strong> · {{ f.rating }}/5 <span class="sub">{{ f.createdAt | date:'MMM d, y' }}</span>
      @if (f.comment) {<p>{{ f.comment }}</p>}@if (f.response) {<p class="sub">Reply: {{ f.response }}</p>}</li>}</ul>}
  } @else {
    @if (!images().length) {<dd-empty icon="gallery" title="No photos yet" text="Photos uploaded for this event will show here."/>}
    @else {<div class="grid">@for (im of images(); track im.id) {<a [href]="im.url" target="_blank" rel="noopener"><img [src]="im.url" [alt]="im.caption || im.eventTitle" loading="lazy"/></a>}</div>}
  }
  @if (pages() > 1) {<dd-pagination [page]="page()" [totalPages]="pages()" (pageChange)="page.set($event); load()"/>}`,
  styles: [PAGE_CSS, `.scroll{overflow-x:auto}ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}li{border-bottom:1px solid var(--dd-border);padding-bottom:10px;overflow-wrap:anywhere}p{margin:4px 0 0}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:10px}`],
})
export class EventRecordsComponent implements OnInit {
  private api = inject(ApiService);
  eventId = input.required<number>();
  kind = input.required<'bookings' | 'feedback' | 'gallery'>();
  bookings = signal<Booking[]>([]); feedback = signal<Feedback[]>([]); images = signal<GalleryImage[]>([]);
  page = signal(0); pages = signal(0); loading = signal(true); error = signal('');

  ngOnInit() { this.load(); }
  load() {
    this.loading.set(true); this.error.set('');
    const eventId = this.eventId();
    const fail = (e: unknown) => { this.error.set(errorMessage(e)); this.loading.set(false); };
    if (this.kind() === 'gallery') {
      this.api.get<GalleryImage[]>('/gallery', { eventId }).subscribe({ next: l => { this.images.set(l); this.loading.set(false); }, error: fail });
      return;
    }
    this.api.get<PageDto<Booking | Feedback>>(`/${this.kind()}`, { eventId, page: this.page(), size: 10 }).subscribe({
      next: p => {
        if (this.kind() === 'bookings') this.bookings.set(p.content as Booking[]); else this.feedback.set(p.content as Feedback[]);
        this.pages.set(p.totalPages); this.loading.set(false);
      },
      error: fail,
    });
  }
}
