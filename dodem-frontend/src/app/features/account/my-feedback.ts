import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { errorMessage } from '../../core/services/error.util';
import { Feedback } from '../../core/models/api.models';
import { EmptyStateComponent, LoadingComponent } from '../../shared/components/ui';

interface Eligible { eventId: number; title: string; endAt: string; }

@Component({
  selector: 'dd-my-feedback',
  imports: [DatePipe, FormsModule, EmptyStateComponent, LoadingComponent],
  template: `
    @if (loading()) {<dd-loading/>}
    @else if (error()) {<div class="dd-card err" role="alert">{{ error() }} <button class="dd-btn dd-btn--ghost" (click)="load()">Retry</button></div>}
    @else {
      <h2>Events awaiting your feedback</h2>
      @if (!eligible().length) {<dd-empty icon="feedback" title="You're all caught up" text="After you attend an event you can rate it here."/>}
      @for (e of eligible(); track e.eventId) {
        <form class="dd-card fb" (ngSubmit)="submit(e)">
          <strong>{{ e.title }}</strong><small>Ended {{ e.endAt | date:'mediumDate' }}</small>
          <div class="stars" role="radiogroup" [attr.aria-label]="'Rating for ' + e.title">
            @for (n of [1,2,3,4,5]; track n) {<button type="button" role="radio" [attr.aria-checked]="rating(e)===n" [attr.aria-label]="n + ' star' + (n>1?'s':'')" [class.on]="n<=rating(e)" (click)="setRating(e, n)">★</button>}
          </div>
          <label [for]="'c'+e.eventId" class="sr">Comment</label>
          <textarea [id]="'c'+e.eventId" rows="3" maxlength="2000" [name]="'c'+e.eventId" placeholder="Share your experience (optional)" [ngModel]="comments()[e.eventId] ?? ''" (ngModelChange)="setComment(e, $event)"></textarea>
          @if (invalid()[e.eventId]) {<div class="er">Please choose a rating from 1 to 5 stars.</div>}
          <button class="dd-btn" type="submit" [disabled]="busyId()===e.eventId">{{ busyId()===e.eventId ? 'Submitting…' : 'Submit feedback' }}</button>
        </form>}
      <h2>Your feedback</h2>
      @if (!mine().length) {<p class="muted">You haven't submitted any feedback yet.</p>}
      @for (f of mine(); track f.id) {
        <article class="dd-card item"><div class="h"><strong>{{ f.eventTitle }}</strong><span class="s">{{ '★'.repeat(f.rating) }}<i>{{ '★'.repeat(5 - f.rating) }}</i></span></div>
          @if (f.comment) {<p>{{ f.comment }}</p>}<small>{{ f.createdAt | date:'mediumDate' }}</small>
          @if (f.response) {<div class="resp"><strong>Organizer response</strong><p>{{ f.response }}</p></div>}</article>}
    }`,
  styles: [`h2{font-size:18px;margin:6px 0 12px}h2:not(:first-child){margin-top:26px}.fb{display:grid;gap:10px;margin-bottom:14px}small,.muted{color:var(--dd-text-muted)}
    .stars{display:flex;gap:2px}.stars button{background:none;border:0;font-size:32px;color:#d8d8de;min-width:44px;min-height:44px;line-height:1}.stars button.on{color:#f2b84b}
    textarea{border:1px solid var(--dd-border);border-radius:10px;padding:10px 12px;font:inherit;resize:vertical;width:100%}textarea:focus{outline:2px solid var(--dd-primary)}
    .fb .dd-btn{justify-self:start}.er{color:var(--dd-danger-text);font-size:12px}.sr{position:absolute;left:-9999px}
    .item{margin-bottom:12px}.h{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}.s{color:#f2b84b;letter-spacing:2px}.s i{color:var(--dd-border);font-style:normal}.item p{margin:8px 0}
    .resp{background:var(--dd-primary-soft);border-radius:10px;padding:10px 14px;margin-top:10px}.resp p{margin:4px 0 0}.err{color:var(--dd-danger-text);display:flex;gap:12px;align-items:center;flex-wrap:wrap}`],
})
export class MyFeedbackComponent {
  private api = inject(ApiService); private toast = inject(ToastService);
  eligible = signal<Eligible[]>([]); mine = signal<Feedback[]>([]); loading = signal(true); error = signal('');
  ratings = signal<Record<number, number>>({}); comments = signal<Record<number, string>>({}); invalid = signal<Record<number, boolean>>({}); busyId = signal<number | null>(null);
  constructor() { this.load(); }
  rating(e: Eligible) { return this.ratings()[e.eventId] ?? 0; }
  setRating(e: Eligible, n: number) { this.ratings.update(r => ({ ...r, [e.eventId]: n })); this.invalid.update(r => ({ ...r, [e.eventId]: false })); }
  setComment(e: Eligible, v: string) { this.comments.update(r => ({ ...r, [e.eventId]: v })); }

  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<Eligible[]>('/me/feedback/eligible').subscribe({
      next: r => {
        this.eligible.set(r);
        this.api.get<Feedback[]>('/me/feedback').subscribe({
          next: m => { this.mine.set(m); this.loading.set(false); },
          error: e => { this.error.set(errorMessage(e)); this.toast.error(this.error()); this.loading.set(false); },
        });
      },
      error: e => { this.error.set(errorMessage(e)); this.toast.error(this.error()); this.loading.set(false); },
    });
  }

  submit(e: Eligible) {
    const rating = this.rating(e);
    if (rating < 1) { this.invalid.update(r => ({ ...r, [e.eventId]: true })); return; }
    this.busyId.set(e.eventId);
    this.api.post<Feedback>('/feedback', { eventId: e.eventId, rating, comment: (this.comments()[e.eventId] ?? '').trim() || undefined }).subscribe({
      next: f => { this.busyId.set(null); this.toast.success('Thanks for your feedback!'); this.eligible.update(l => l.filter(x => x.eventId !== e.eventId)); this.mine.update(l => [f, ...l]); },
      error: err => { this.busyId.set(null); this.toast.error(errorMessage(err)); },
    });
  }
}
