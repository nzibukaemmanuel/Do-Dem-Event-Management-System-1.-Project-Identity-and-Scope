import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChartConfiguration } from 'chart.js';
import { BaseChartDirective, provideCharts, withDefaultRegisterables } from 'ng2-charts';
import { FinSummary, FinTx, PageDto } from '../../core/models/api.models';
import { ApiService, Query } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon';
import { LookupService } from '../../shared/components/lookup';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { EmptyStateComponent, LoadingComponent, PaginationComponent, StatCardComponent } from '../../shared/components/ui';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ThemeService } from '../../core/services/theme.service';
import { ExpenseModalComponent } from './expense-modal';

@Component({
  selector: 'dd-financials',
  imports: [DatePipe, FormsModule, BaseChartDirective, IconComponent, EmptyStateComponent, LoadingComponent, PaginationComponent, StatCardComponent, MoneyPipe, ExpenseModalComponent],
  providers: [provideCharts(withDefaultRegisterables())],
  template: `
  <div class="toolbar">
    <div class="fld"><label for="ff">From</label><input id="ff" type="date" [(ngModel)]="from" (ngModelChange)="reload()"/></div>
    <div class="fld"><label for="ft">To</label><input id="ft" type="date" [(ngModel)]="to" (ngModelChange)="reload()"/></div>
    <div class="fld"><label for="fe">Event</label><select id="fe" [(ngModel)]="eventId" (ngModelChange)="reload()"><option value="">All events</option>
      @for (e of lookup.events(); track e.id) {<option [value]="e.id">{{ e.title }}</option>}</select></div>
    <span class="grow"></span>
    <button class="btn ghost" (click)="exportCsv()"><dd-icon name="download" [size]="16"/>Export CSV</button>
    <button class="btn" (click)="expenseOpen.set(true)"><dd-icon name="plus" [size]="16"/>Add expense</button>
  </div>
  @if (error()) {<div class="err-box">{{ error() }}<button class="btn plain" (click)="reload()">Retry</button></div>}
  @if (sum(); as s) {
    <div class="cards-grid">
      <dd-stat-card icon="financials" label="Total revenue" [value]="fmt(s.totalRevenue)"/>
      <dd-stat-card icon="refresh" label="Refunds" [value]="fmt(s.totalRefunds)"/>
      <dd-stat-card icon="invoices" label="Expenses" [value]="fmt(s.totalExpenses)"/>
      <dd-stat-card icon="check" label="Net profit" [value]="fmt(s.netProfit)"/>
      <dd-stat-card icon="clock" label="Pending payments" [value]="fmt(s.pendingPayments)"/>
      <dd-stat-card icon="bookings" [label]="s.successfulPayments + ' successful payments'" [value]="fmt(s.successfulAmount)"/>
    </div>
    <div class="charts">
      <div class="card"><h3>Revenue per month</h3>@if (s.revenuePerMonth.length) {<div class="cv"><canvas baseChart [type]="'bar'" [data]="monthData()" [options]="barOpts()"></canvas></div>}
        @else {<dd-empty icon="financials" title="No revenue yet" text="Revenue appears once bookings are paid."/>}</div>
      <div class="card"><h3>Revenue per event</h3>@if (s.revenuePerEvent.length) {<div class="cv"><canvas baseChart [type]="'doughnut'" [data]="eventData()" [options]="pieOpts"></canvas></div>}
        @else {<dd-empty icon="events" title="No event revenue" text="Nothing to show for this period."/>}</div>
    </div>
  } @else if (loadingSum()) {<dd-loading/>}

  <div class="toolbar tx-bar"><h3 class="grow">Transactions</h3>
    <div class="fld"><label for="ty">Type</label><select id="ty" [(ngModel)]="type" (ngModelChange)="page.set(0); loadTx()"><option value="">All types</option>
      <option value="REVENUE">Revenue</option><option value="REFUND">Refund</option><option value="EXPENSE">Expense</option></select></div></div>
  <div class="card flush">
    @if (loadingTx()) {<dd-loading/>}
    @else if (!rows().length) {<dd-empty icon="invoices" title="No transactions" text="No transactions match these filters."/>}
    @else {
      <div class="tbl-wrap collapse"><table class="tbl"><thead><tr><th>Date</th><th>Type</th><th>Event</th><th>Description</th><th class="num">Amount</th><th></th></tr></thead><tbody>
        @for (t of rows(); track t.id) {<tr><td>{{ t.occurredAt | date:'MMM d, y, h:mm a' }}</td><td><span class="ty" [class]="t.type">{{ t.type }}</span></td><td>{{ t.eventTitle || '—' }}</td>
          <td>{{ t.description || '—' }}</td><td class="num amt" [class]="t.type">{{ sign(t) }}{{ t.amount | money:t.currency }}@if (t.currency !== cur()) {<div class="sub">≈ {{ t.baseAmount | money:cur() }}</div>}</td>
          <td class="num">@if (t.type==='EXPENSE') {<button class="icon-btn" aria-label="Delete expense" (click)="remove(t)"><dd-icon name="trash" [size]="18"/></button>}</td></tr>}
      </tbody></table></div>
      <div class="mcards">@for (t of rows(); track t.id) {<div class="mcard"><div class="top"><span class="ty" [class]="t.type">{{ t.type }}</span><strong class="amt" [class]="t.type">{{ sign(t) }}{{ t.amount | money:t.currency }}@if (t.currency !== cur()) { <small>(≈ {{ t.baseAmount | money:cur() }})</small>}</strong></div>
        <div>{{ t.description || '—' }}</div><div class="sub">{{ t.eventTitle || 'General' }} · {{ t.occurredAt | date:'MMM d, y' }}</div>
        @if (t.type==='EXPENSE') {<button class="btn danger" (click)="remove(t)">Delete expense</button>}</div>}</div>
      <dd-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="page.set($event); loadTx()"/>
    }
  </div>
  <dd-expense-modal [open]="expenseOpen()" [events]="lookup.events()" (closed)="expenseOpen.set(false)" (saved)="expenseOpen.set(false); reload()"/>`,
  styles: [PAGE_CSS, `.charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px;margin-bottom:20px}
    .cv{position:relative;height:280px}.tx-bar{margin-top:8px;align-items:center}.tx-bar h3{margin:0}
    .ty{font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px}.ty.REVENUE{background:var(--dd-success-soft);color:#1d7449}.ty.REFUND{background:var(--dd-warning-soft);color:#7d5509}.ty.EXPENSE{background:var(--dd-danger-soft);color:#b32d2d}
    .amt.REVENUE{color:#1d7449}.amt.REFUND,.amt.EXPENSE{color:#b32d2d}.amt{font-weight:600}`],
})
export class FinancialsComponent {
  private api = inject(ApiService); private toast = inject(ToastService); private confirm = inject(ConfirmService);
  lookup = inject(LookupService); cur = this.lookup.currency;
  from = ''; to = ''; eventId = ''; type = '';
  sum = signal<FinSummary | null>(null); rows = signal<FinTx[]>([]); page = signal(0); totalPages = signal(0);
  loadingSum = signal(true); loadingTx = signal(true); error = signal(''); expenseOpen = signal(false);

  private palette = ['#F47B32', '#17182D', '#35A66F', '#F2B84B', '#6C7BD9', '#E65B5B', '#8E8E99', '#2BA5B5'];
  private theme = inject(ThemeService);
  barOpts = computed<ChartConfiguration<'bar'>['options']>(() => {
    const dark = this.theme.theme() === 'dark', text = dark ? '#a3a3b8' : '#666670', grid = dark ? '#2d2e4d' : '#eeeef0';
    return { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
      scales: { x: { ticks: { color: text }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: text }, grid: { color: grid } } } };
  });
  pieOpts: ChartConfiguration<'doughnut'>['options'] = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } };
  monthData = computed(() => {
    const s = this.sum();
    return { labels: s?.revenuePerMonth.map(m => m.label) ?? [], datasets: [{ data: s?.revenuePerMonth.map(m => m.amount) ?? [], backgroundColor: '#F47B32', borderRadius: 6, label: 'Revenue' }] };
  });
  eventData = computed(() => {
    const s = this.sum();
    return { labels: s?.revenuePerEvent.map(m => m.label) ?? [], datasets: [{ data: s?.revenuePerEvent.map(m => m.amount) ?? [], backgroundColor: this.palette }] };
  });

  constructor() { this.lookup.load(); this.reload(); }
  fmt(v: number) { return new Intl.NumberFormat('en-US', { style: 'currency', currency: this.cur(), maximumFractionDigits: 2 }).format(v); }
  sign(t: FinTx) { return t.type === 'REVENUE' ? '+' : '-'; }
  private filters(): Query { return { from: this.from, to: this.to, eventId: this.eventId }; }
  reload() { this.page.set(0); this.loadSummary(); this.loadTx(); }
  loadSummary() {
    this.loadingSum.set(true); this.error.set('');
    this.api.get<FinSummary>('/financials/summary', this.filters()).subscribe({
      next: s => { this.sum.set(s); this.loadingSum.set(false); },
      error: e => { this.loadingSum.set(false); this.error.set(errorMessage(e)); this.toast.error(errorMessage(e)); },
    });
  }
  loadTx() {
    this.loadingTx.set(true);
    this.api.get<PageDto<FinTx>>('/financials/transactions', { ...this.filters(), type: this.type, page: this.page(), size: 10 }).subscribe({
      next: p => { this.rows.set(p.content); this.totalPages.set(p.totalPages); this.loadingTx.set(false); },
      error: e => { this.loadingTx.set(false); this.toast.error(errorMessage(e)); },
    });
  }
  exportCsv() { this.api.download('/financials/export', { ...this.filters(), type: this.type }, 'financials.csv'); }
  async remove(t: FinTx) {
    if (!await this.confirm.ask({ title: 'Delete expense?', message: `"${t.description ?? 'Expense'}" will be removed from your financials.`, confirmText: 'Delete', danger: true })) return;
    this.api.delete('/financials/expenses/' + t.id).subscribe({
      next: () => { this.toast.success('Expense deleted.'); this.reload(); },
      error: e => this.toast.error(errorMessage(e)),
    });
  }
}
