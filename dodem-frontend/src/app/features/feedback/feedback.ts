import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Feedback, FeedbackSummary, PageDto } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon';
import { LookupService } from '../../shared/components/lookup';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { EmptyStateComponent, LoadingComponent, ModalComponent, PaginationComponent, SearchInputComponent } from '../../shared/components/ui';
import { StarsComponent } from './stars';

@Component({
  selector: 'dd-feedback',
  imports: [DatePipe, FormsModule, IconComponent, StarsComponent, EmptyStateComponent, LoadingComponent, ModalComponent, PaginationComponent, SearchInputComponent],
  template: `
  @if (sum(); as s) {
    <div class="sumrow">
      <div class="card overall"><div class="sub">Overall rating</div><div class="big">{{ s.average.toFixed(1) }}</div><dd-stars [value]="s.average" style="--sz:20px"/><div class="sub">{{ s.count }} review{{ s.count === 1 ? '' : 's' }}</div></div>
      <div class="card per"><h3>Average per event</h3>
        @if (!s.perEvent.length) {<p class="muted">No ratings yet.</p>}
        @for (p of s.perEvent; track p.eventId) {<div class="pe"><span class="t">{{ p.eventTitle }}</span><dd-stars [value]="p.average"/><span class="sub">{{ p.average.toFixed(1) }} ({{ p.count }})</span></div>}</div>
    </div>}
  <div class="toolbar">
    <dd-search-input placeholder="Search comments or customers" (search)="q=$event; reload()"/>
    <div class="fld"><label for="fe">Event</label><select id="fe" [(ngModel)]="eventId" (ngModelChange)="reload()"><option value="">All events</option>
      @for (e of lookup.events(); track e.id) {<option [value]="e.id">{{ e.title }}</option>}</select></div>
    <div class="fld"><label for="fr">Rating</label><select id="fr" [(ngModel)]="rating" (ngModelChange)="reload()"><option value="">Any</option>
      @for (r of [5,4,3,2,1]; track r) {<option [value]="r">{{ r }} star{{ r === 1 ? '' : 's' }}</option>}</select></div>
  </div>
  @if (error()) {<div class="err-box">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  @if (loading()) {<dd-loading/>}
  @else if (!rows().length) {<div class="card"><dd-empty icon="feedback" title="No feedback found" text="Attendee reviews appear here after events end."/></div>}
  @else {
    <div class="list">@for (f of rows(); track f.id) {
      <article class="card fb"><div class="top"><div><strong>{{ f.customerName }}</strong><div class="sub">{{ f.eventTitle }} · {{ f.createdAt | date:'MMM d, y' }}</div></div><dd-stars [value]="f.rating" style="--sz:18px"/></div>
        @if (f.comment) {<p class="cm">{{ f.comment }}</p>} @else {<p class="muted">No comment left.</p>}
        @if (f.response) {<div class="resp"><strong>Your response</strong><p>{{ f.response }}</p></div>}
        <div class="row"><button class="btn ghost" (click)="startRespond(f)"><dd-icon name="mail" [size]="16"/>{{ f.response ? 'Edit response' : 'Respond' }}</button>
          <button class="btn danger" (click)="remove(f)"><dd-icon name="trash" [size]="16"/>Delete</button></div></article>}</div>
    <dd-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="page.set($event); load()"/>
  }
  <dd-modal [open]="target() !== null" title="Respond to feedback" [width]="520" (closed)="target.set(null)">
    @if (target(); as t) {
      <p class="muted">{{ t.customerName }} — {{ t.comment || 'No comment' }}</p>
      <div class="fld"><label for="rs">Your response</label><textarea id="rs" rows="5" maxlength="2000" [(ngModel)]="text" [class.bad]="touched && !text.trim()"></textarea>
        @if (touched && !text.trim()) {<span class="err">A response is required.</span>}</div>
      <div class="row end"><button class="btn plain" (click)="target.set(null)">Cancel</button><button class="btn" [disabled]="busy()" (click)="respond(t)">{{ busy() ? 'Saving…' : 'Save response' }}</button></div>}
  </dd-modal>`,
  styles: [PAGE_CSS, `.sumrow{display:grid;grid-template-columns:minmax(200px,260px) 1fr;gap:16px;margin-bottom:16px}.overall{text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px}
    .big{font-size:44px;font-weight:700;color:var(--dd-primary-text);line-height:1}.pe{display:flex;align-items:center;gap:12px;padding:6px 0;flex-wrap:wrap}.pe .t{flex:1 1 160px;min-width:0;font-weight:500}
    .list{display:grid;gap:14px}.fb{display:flex;flex-direction:column;gap:10px}.top{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}.cm{margin:0;overflow-wrap:anywhere}
    .resp{background:var(--dd-tint);border-left:3px solid var(--dd-primary);border-radius:8px;padding:10px 14px}.resp p{margin:4px 0 0;overflow-wrap:anywhere}.end{justify-content:flex-end;margin-top:14px}
    @media (max-width:720px){.sumrow{grid-template-columns:1fr}}`],
})
export class FeedbackComponent {
  private api = inject(ApiService); private toast = inject(ToastService); private confirm = inject(ConfirmService);
  lookup = inject(LookupService);
  q = ''; eventId = ''; rating = '';
  sum = signal<FeedbackSummary | null>(null); rows = signal<Feedback[]>([]); page = signal(0); totalPages = signal(0);
  loading = signal(true); error = signal(''); target = signal<Feedback | null>(null); text = ''; touched = false; busy = signal(false);

  constructor() { this.lookup.load(); this.loadSummary(); this.load(); }
  loadSummary() { this.api.get<FeedbackSummary>('/feedback/summary').subscribe({ next: s => this.sum.set(s), error: e => this.toast.error(errorMessage(e)) }); }
  reload() { this.page.set(0); this.load(); }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<PageDto<Feedback>>('/feedback', { q: this.q, eventId: this.eventId, rating: this.rating, page: this.page(), size: 10 }).subscribe({
      next: p => { this.rows.set(p.content); this.totalPages.set(p.totalPages); this.loading.set(false); },
      error: e => { this.loading.set(false); this.error.set(errorMessage(e)); this.toast.error(errorMessage(e)); },
    });
  }
  startRespond(f: Feedback) { this.text = f.response ?? ''; this.touched = false; this.target.set(f); }
  respond(f: Feedback) {
    this.touched = true;
    if (!this.text.trim()) return;
    this.busy.set(true);
    this.api.put<Feedback>(`/feedback/${f.id}/response`, { response: this.text.trim() }).subscribe({
      next: u => { this.busy.set(false); this.target.set(null); this.rows.update(l => l.map(x => x.id === u.id ? u : x)); this.toast.success('Response saved.'); },
      error: e => { this.busy.set(false); this.toast.error(errorMessage(e)); },
    });
  }
  async remove(f: Feedback) {
    if (!await this.confirm.ask({ title: 'Delete feedback?', message: 'Remove this feedback permanently? This also updates your ratings.', confirmText: 'Delete', danger: true })) return;
    this.api.delete('/feedback/' + f.id).subscribe({
      next: () => { this.toast.success('Feedback deleted.'); this.loadSummary(); this.load(); },
      error: e => this.toast.error(errorMessage(e)),
    });
  }
}
