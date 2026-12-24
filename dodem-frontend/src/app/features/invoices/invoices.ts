import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Invoice, PageDto } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { BadgeComponent, EmptyStateComponent, LoadingComponent, ModalComponent, PaginationComponent, SearchInputComponent } from '../../shared/components/ui';
import { MoneyPipe } from '../../shared/pipes/money.pipe';

@Component({
  selector: 'dd-invoices',
  imports: [DatePipe, FormsModule, IconComponent, BadgeComponent, EmptyStateComponent, LoadingComponent, ModalComponent, PaginationComponent, SearchInputComponent, MoneyPipe],
  template: `
  <div class="toolbar">
    <dd-search-input placeholder="Search invoice number, customer or event" (search)="q=$event; reload()"/>
    <div class="fld"><label for="ps">Payment status</label><select id="ps" [(ngModel)]="paymentStatus" (ngModelChange)="reload()">
      <option value="">All</option>@for (s of statuses; track s) {<option [value]="s">{{ s }}</option>}</select></div>
  </div>
  @if (error()) {<div class="err-box">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  <div class="card flush">
    @if (loading()) {<dd-loading/>}
    @else if (!rows().length) {<dd-empty icon="invoices" title="No invoices found" text="Invoices are created when bookings are paid."/>}
    @else {
      <div class="tbl-wrap collapse"><table class="tbl"><thead><tr><th>Invoice</th><th>Customer</th><th>Event</th><th>Issued</th><th class="num">Total</th><th>Status</th></tr></thead><tbody>
        @for (i of rows(); track i.id) {<tr class="click" tabindex="0" (click)="show(i.id)" (keydown.enter)="show(i.id)">
          <td><strong>{{ i.number }}</strong></td><td>{{ i.customerName }}<div class="sub">{{ i.customerEmail }}</div></td><td>{{ i.eventTitle }}</td>
          <td>{{ i.issueDate | date:'mediumDate' }}</td><td class="num">{{ i.total | money:i.currency }}</td><td><dd-badge [value]="i.paymentStatus"/></td></tr>}
      </tbody></table></div>
      <div class="mcards">@for (i of rows(); track i.id) {<button class="mcard" (click)="show(i.id)">
        <div class="top"><strong>{{ i.number }}</strong><span>{{ i.total | money:i.currency }}</span></div><div>{{ i.customerName }}</div>
        <div class="sub">{{ i.eventTitle }}</div><div class="row"><dd-badge [value]="i.paymentStatus"/><span class="sub">{{ i.issueDate | date:'mediumDate' }}</span></div></button>}</div>
      <dd-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="page.set($event); load()"/>
    }
  </div>

  <dd-modal [open]="detailOpen()" [title]="inv() ? 'Invoice ' + inv()!.number : 'Invoice'" [width]="720" (closed)="detailOpen.set(false)">
    @if (detailLoading()) {<dd-loading/>}
    @else if (inv(); as i) {
      <div class="grid">
        <div><div class="sub">Billed to</div><strong>{{ i.customerName }}</strong><div>{{ i.customerEmail }}</div></div>
        <div><div class="sub">Event</div><strong>{{ i.eventTitle }}</strong><div>{{ i.eventStart | date:'medium' }}</div></div>
        <div><div class="sub">Issue date</div>{{ i.issueDate | date:'mediumDate' }}<div class="sub">Due {{ i.dueDate | date:'mediumDate' }}</div></div>
        <div><div class="sub">Status</div><dd-badge [value]="i.paymentStatus"/><div class="sub">Booking {{ i.bookingReference }}</div></div>
      </div>
      <div class="tbl-wrap"><table class="tbl" style="min-width:440px"><thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Amount</th></tr></thead><tbody>
        @for (l of i.lines; track $index) {<tr><td>{{ l.description }}</td><td class="num">{{ l.quantity }}</td><td class="num">{{ l.unitPrice | money:i.currency }}</td><td class="num">{{ l.total | money:i.currency }}</td></tr>}
      </tbody></table></div>
      <div class="totals"><div><span>Subtotal</span><span>{{ i.subtotal | money:i.currency }}</span></div><div><span>Fees</span><span>{{ i.fees | money:i.currency }}</span></div>
        <div class="t"><span>Total</span><span>{{ i.total | money:i.currency }}</span></div></div>
      <div class="row acts"><button class="btn" (click)="pdf(i)"><dd-icon name="download" [size]="16"/>Download PDF</button>
        <button class="btn ghost" [disabled]="printing()" (click)="print(i)"><dd-icon name="print" [size]="16"/>{{ printing() ? 'Preparing…' : 'Print' }}</button></div>
    }
  </dd-modal>`,
  styles: [PAGE_CSS, `.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;margin-bottom:16px}
    .totals{margin:14px 0 0 auto;max-width:280px}.totals div{display:flex;justify-content:space-between;padding:5px 0}.totals .t{border-top:1px solid var(--dd-border);font-weight:700;font-size:16px;margin-top:4px;padding-top:10px}
    .acts{margin-top:18px;justify-content:flex-end}`],
})
export class InvoicesComponent {
  private api = inject(ApiService); private toast = inject(ToastService);
  statuses = ['PENDING', 'SUCCESSFUL', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'];
  q = ''; paymentStatus = '';
  rows = signal<Invoice[]>([]); page = signal(0); totalPages = signal(0); loading = signal(true); error = signal('');
  inv = signal<Invoice | null>(null); detailOpen = signal(false); detailLoading = signal(false); printing = signal(false);

  constructor() { this.load(); }
  reload() { this.page.set(0); this.load(); }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<PageDto<Invoice>>('/invoices', { q: this.q, paymentStatus: this.paymentStatus, page: this.page(), size: 10 }).subscribe({
      next: p => { this.rows.set(p.content); this.totalPages.set(p.totalPages); this.loading.set(false); },
      error: e => { this.loading.set(false); this.error.set(errorMessage(e)); this.toast.error(errorMessage(e)); },
    });
  }
  show(id: number) {
    this.inv.set(null); this.detailOpen.set(true); this.detailLoading.set(true);
    this.api.get<Invoice>('/invoices/' + id).subscribe({
      next: i => { this.inv.set(i); this.detailLoading.set(false); },
      error: e => { this.detailLoading.set(false); this.detailOpen.set(false); this.toast.error(errorMessage(e)); },
    });
  }
  pdf(i: Invoice) { this.api.download(`/invoices/${i.id}/pdf`, undefined, `${i.number}.pdf`); }
  print(i: Invoice) {
    this.printing.set(true);
    this.api.blobUrl(`/invoices/${i.id}/pdf`).subscribe({
      next: url => {
        this.printing.set(false);
        const w = window.open(url, '_blank');
        if (!w) { this.toast.error('Pop-up blocked. Allow pop-ups to print, or download the PDF instead.'); return; }
        w.addEventListener('load', () => { try { w.focus(); w.print(); } catch { /* viewer handles printing */ } });
      },
      error: e => { this.printing.set(false); this.toast.error(errorMessage(e)); },
    });
  }
}
