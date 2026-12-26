import { ZonedDatePipe } from '../../shared/pipes/zoned-date.pipe';
import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Activity, StaffMember } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon';
import { EmptyStateComponent, LoadingComponent } from '../../shared/components/ui';
import { fromZonedInput, toZonedInput } from './event-helpers';

function endAfter(g: AbstractControl): ValidationErrors | null {
  const s = g.get('startsAt')?.value, e = g.get('endsAt')?.value;
  return s && e && new Date(e) <= new Date(s) ? { range: true } : null;
}

/** Schedule / activities of one event: list + add + edit + delete. */
@Component({
  selector: 'dd-activities',
  imports: [ZonedDatePipe, ReactiveFormsModule, IconComponent, EmptyStateComponent, LoadingComponent],
  template: `
  <form [formGroup]="form" (ngSubmit)="save()" novalidate class="f">
    <h4>{{ editing() ? 'Edit activity' : 'Add activity' }}</h4>
    @if (formError()) {<div class="alert" role="alert">{{ formError() }}</div>}
    <label [for]="uid + '-t'">Title *</label>
    <input [id]="uid + '-t'" formControlName="title" maxlength="200" [class.bad]="bad('title')" placeholder="e.g. Keynote speech"/>
    @if (bad('title')) {<span class="e">Title is required.</span>}
    <label [for]="uid + '-d'">Description</label>
    <input [id]="uid + '-d'" formControlName="description" maxlength="500"/>
    <div class="two">
      <div><label [for]="uid + '-s'">Start *</label><input [id]="uid + '-s'" type="datetime-local" formControlName="startsAt" [class.bad]="bad('startsAt')"/>
        @if (bad('startsAt')) {<span class="e">Start is required.</span>}</div>
      <div><label [for]="uid + '-e'">End</label><input [id]="uid + '-e'" type="datetime-local" formControlName="endsAt" [class.bad]="form.errors?.['range']"/>
        @if (form.errors?.['range']) {<span class="e">End must be after start.</span>}</div>
    </div>
    <fieldset>
      <legend>Team on this activity</legend>
      @if (!team().length) {<small>Add people in the Staff tab first.</small>}
      @for (s of team(); track s.userId) {<label class="chk"><input type="checkbox" [checked]="picked().has(s.userId)" (change)="pick(s.userId)"/> {{ s.fullName }}</label>}
    </fieldset>
    <div class="actions">
      @if (editing()) {<button type="button" class="dd-btn dd-btn--ghost" (click)="reset()">Cancel edit</button>}
      <button class="dd-btn" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : (editing() ? 'Save activity' : 'Add activity') }}</button>
    </div>
  </form>

  @if (loading()) {<dd-loading/>}
  @else if (error()) {<div class="err" role="alert">{{ error() }} <button class="dd-btn dd-btn--ghost" (click)="load()">Retry</button></div>}
  @else if (!items().length) {<dd-empty icon="clock" title="No activities scheduled" text="Add sessions, talks or breaks to build the event schedule."/>}
  @else {
    <ul class="list">
      @for (a of items(); track a.id) {
        <li><div class="when"><strong>{{ a.startsAt | zdate:'MMM d':timezone() }}</strong><span>{{ a.startsAt | zdate:'h:mm a':timezone() }}{{ a.endsAt ? ' - ' + (a.endsAt | zdate:'h:mm a z':timezone()) : '' }}</span></div>
          <div class="what"><strong>{{ a.title }}</strong>@if (a.description) {<small>{{ a.description }}</small>}
            @if (a.team.length) {<small>Team: @for (s of a.team; track s.userId; let last = $last) {{{ s.fullName }}{{ last ? '' : ', ' }}}</small>}</div>
          <span class="btns"><button type="button" class="ib" (click)="edit(a)" aria-label="Edit activity"><dd-icon name="edit" [size]="16"/></button>
            <button type="button" class="ib del" (click)="remove(a)" aria-label="Delete activity"><dd-icon name="trash" [size]="16"/></button></span></li>
      }
    </ul>
  }`,
  styles: [`
    .f{display:flex;flex-direction:column;gap:8px;background:var(--dd-surface-2);border-radius:14px;padding:16px;margin-bottom:16px}h4{font-size:14px}
    label{font-weight:600;font-size:13px}input{width:100%;border:1px solid var(--dd-border);border-radius:10px;padding:10px 12px;font:inherit;min-height:42px;background:var(--dd-surface)}
    fieldset{border:0;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px 16px}legend{font-weight:600;font-size:13px;margin-bottom:4px}
    .chk{display:flex;gap:6px;align-items:center;font-weight:500}.chk input{width:auto;min-height:0}fieldset small{color:var(--dd-text-muted)}
    .two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.bad{border-color:var(--dd-danger)!important}.e{color:var(--dd-danger-text);font-size:12px}
    .alert,.err{background:var(--dd-danger-soft);color:var(--dd-danger-text);padding:10px 12px;border-radius:10px}.actions{display:flex;justify-content:flex-end;gap:10px}
    .list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
    li{display:flex;gap:14px;align-items:center;border:1px solid var(--dd-border);border-radius:12px;padding:10px 12px}
    .when{display:flex;flex-direction:column;min-width:96px;color:var(--dd-text-muted);font-size:12px}.when strong{color:var(--dd-primary-text);font-size:14px}
    .what{flex:1;min-width:0;display:flex;flex-direction:column}.what small{color:var(--dd-text-muted)}.btns{display:flex;gap:6px}
    .ib{width:40px;height:40px;border-radius:50%;border:1px solid var(--dd-border);background:var(--dd-surface);display:grid;place-items:center}.ib.del{color:var(--dd-danger-text)}
    @media (max-width:560px){.two{grid-template-columns:1fr}li{flex-wrap:wrap}}
  `],
})
export class ActivitiesComponent implements OnInit {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private static n = 0;
  uid = 'act' + ++ActivitiesComponent.n;

  eventId = input.required<number>();
  /** IANA zone of the event; activity times are entered and shown in it. */
  timezone = input('UTC');
  /** Suggested start (ISO) for new activities, e.g. the event start. */
  defaultStart = input<string | undefined>();
  changed = output<void>();

  items = signal<Activity[]>([]);
  team = signal<StaffMember[]>([]);
  picked = signal(new Set<number>());
  loading = signal(true); error = signal(''); saving = signal(false); formError = signal(''); tried = signal(false);
  editing = signal<Activity | null>(null);

  form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(200)]], description: [''], startsAt: ['', Validators.required], endsAt: [''],
  }, { validators: endAfter });

  ngOnInit() {
    this.load(); this.reset();
    this.api.get<StaffMember[]>(`/events/${this.eventId()}/staff`).subscribe({ next: l => this.team.set(l), error: e => this.toast.error(errorMessage(e, 'Could not load the team.')) });
  }
  pick(id: number) { this.picked.update(s => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }); }
  bad(n: string) { const c = this.form.get(n); return !!c && c.invalid && (c.touched || this.tried()); }

  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<Activity[]>(`/events/${this.eventId()}/activities`).subscribe({
      next: l => { this.items.set([...l].sort((a, b) => a.startsAt.localeCompare(b.startsAt))); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e, 'Could not load activities.')); this.loading.set(false); },
    });
  }
  reset() {
    this.editing.set(null); this.tried.set(false); this.formError.set(''); this.picked.set(new Set());
    this.form.reset({ title: '', description: '', startsAt: toZonedInput(this.defaultStart(), this.timezone()), endsAt: '' });
  }
  edit(a: Activity) {
    this.editing.set(a); this.tried.set(false); this.formError.set(''); this.picked.set(new Set(a.team.map(s => s.userId)));
    this.form.reset({ title: a.title, description: a.description ?? '', startsAt: toZonedInput(a.startsAt, this.timezone()), endsAt: toZonedInput(a.endsAt, this.timezone()) });
  }
  save() {
    this.tried.set(true); this.formError.set('');
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const body = { title: v.title!.trim(), description: v.description || undefined, startsAt: fromZonedInput(v.startsAt, this.timezone()), endsAt: fromZonedInput(v.endsAt, this.timezone()), staffIds: [...this.picked()] };
    const a = this.editing();
    this.saving.set(true);
    const req = a ? this.api.put<Activity>(`/events/${this.eventId()}/activities/${a.id}`, body) : this.api.post<Activity>(`/events/${this.eventId()}/activities`, body);
    req.subscribe({
      next: () => { this.saving.set(false); this.toast.success(a ? 'Activity updated' : 'Activity added'); this.reset(); this.load(); this.changed.emit(); },
      error: e => { this.saving.set(false); this.formError.set(errorMessage(e, 'Could not save the activity.')); },
    });
  }
  async remove(a: Activity) {
    if (!await this.confirm.ask({ title: 'Delete activity?', message: `"${a.title}" will be removed from the schedule.`, confirmText: 'Delete', danger: true })) return;
    this.api.delete(`/events/${this.eventId()}/activities/${a.id}`).subscribe({
      next: () => { this.toast.success('Activity deleted'); if (this.editing()?.id === a.id) this.reset(); this.load(); this.changed.emit(); },
      error: e => this.toast.error(errorMessage(e)),
    });
  }
}
