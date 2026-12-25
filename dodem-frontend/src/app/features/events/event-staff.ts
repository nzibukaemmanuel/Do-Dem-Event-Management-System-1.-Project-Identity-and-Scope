import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { StaffMember } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon';
import { EmptyStateComponent, LoadingComponent } from '../../shared/components/ui';

/** Door/check-in staff assigned to one event. */
@Component({
  selector: 'dd-event-staff',
  imports: [ReactiveFormsModule, IconComponent, EmptyStateComponent, LoadingComponent],
  template: `
  <form [formGroup]="form" (ngSubmit)="add()" novalidate class="f">
    <h4>Add staff member</h4>
    <p class="hint">Enter the email of an existing account, or add a name and password to create a new staff login.</p>
    @if (formError()) {<div class="alert" role="alert">{{ formError() }}</div>}
    <div class="g">
      <div><label for="st-email">Email *</label><input id="st-email" type="email" formControlName="email" autocomplete="off" [class.bad]="bad('email')"/>
        @if (bad('email')) {<span class="e">Enter a valid email address.</span>}</div>
      <div><label for="st-name">Full name</label><input id="st-name" formControlName="fullName" maxlength="150" autocomplete="off"/></div>
      <div><label for="st-pw">Password (new accounts)</label><input id="st-pw" type="password" formControlName="password" autocomplete="new-password" [class.bad]="bad('password')"/>
        @if (bad('password')) {<span class="e">Password must be 8 to 72 characters.</span>}</div>
    </div>
    <div class="actions"><button class="dd-btn" type="submit" [disabled]="saving()">{{ saving() ? 'Adding…' : 'Add staff' }}</button></div>
  </form>
  @if (loading()) {<dd-loading/>}
  @else if (error()) {<div class="alert" role="alert">{{ error() }} <button class="dd-btn dd-btn--ghost" (click)="load()">Retry</button></div>}
  @else if (!items().length) {<dd-empty icon="users" title="No staff assigned" text="Staff can scan tickets at the door for this event."/>}
  @else {<ul>@for (s of items(); track s.userId) {<li><span class="av">{{ (s.fullName || s.email).charAt(0).toUpperCase() }}</span>
    <div><strong>{{ s.fullName }}</strong><small>{{ s.email }}</small></div>
    <button type="button" class="ib" (click)="remove(s)" [attr.aria-label]="'Remove ' + s.email"><dd-icon name="trash" [size]="16"/></button></li>}</ul>}`,
  styles: [`
    .f{display:flex;flex-direction:column;gap:8px;background:var(--dd-surface-2);border-radius:14px;padding:16px;margin-bottom:16px}h4{font-size:14px}.hint{margin:0;color:var(--dd-text-muted);font-size:12.5px}
    .g{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}label{font-weight:600;font-size:13px;display:block;margin-bottom:4px}
    input{width:100%;border:1px solid var(--dd-border);border-radius:10px;padding:10px 12px;font:inherit;min-height:42px;background:var(--dd-surface)}
    .bad{border-color:var(--dd-danger)!important}.e{color:var(--dd-danger-text);font-size:12px}.alert{background:var(--dd-danger-soft);color:var(--dd-danger-text);padding:10px 12px;border-radius:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
    .actions{display:flex;justify-content:flex-end}ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
    li{display:flex;gap:12px;align-items:center;border:1px solid var(--dd-border);border-radius:12px;padding:10px 12px}li div{flex:1;min-width:0}li small{display:block;color:var(--dd-text-muted);overflow-wrap:anywhere}
    .av{width:40px;height:40px;border-radius:50%;background:var(--dd-primary-soft);color:var(--dd-primary-text);display:grid;place-items:center;font-weight:700;flex:none}
    .ib{width:40px;height:40px;border-radius:50%;border:1px solid var(--dd-border);background:var(--dd-surface);color:var(--dd-danger-text);display:grid;place-items:center}
    @media (max-width:760px){.g{grid-template-columns:1fr}}
  `],
})
export class EventStaffComponent implements OnInit {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  eventId = input.required<number>();
  items = signal<StaffMember[]>([]);
  loading = signal(true); error = signal(''); saving = signal(false); formError = signal(''); tried = signal(false);
  form = this.fb.group({ email: ['', [Validators.required, Validators.email]], fullName: [''], password: ['', [Validators.minLength(8), Validators.maxLength(72)]] });

  ngOnInit() { this.load(); }
  bad(n: string) { const c = this.form.get(n); return !!c && c.invalid && (c.touched || this.tried()); }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<StaffMember[]>(`/events/${this.eventId()}/staff`).subscribe({
      next: l => { this.items.set(l); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e, 'Could not load staff.')); this.loading.set(false); },
    });
  }
  add() {
    this.tried.set(true); this.formError.set('');
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.api.post<StaffMember>(`/events/${this.eventId()}/staff`, { email: v.email!.trim(), fullName: v.fullName || undefined, password: v.password || undefined }).subscribe({
      next: () => { this.saving.set(false); this.toast.success('Staff member added'); this.tried.set(false); this.form.reset({ email: '', fullName: '', password: '' }); this.load(); },
      error: e => { this.saving.set(false); this.formError.set(errorMessage(e, 'Could not add the staff member.')); },
    });
  }
  async remove(s: StaffMember) {
    if (!await this.confirm.ask({ title: 'Remove staff member?', message: `${s.email} will lose check-in access to this event.`, confirmText: 'Remove', danger: true })) return;
    this.api.delete(`/events/${this.eventId()}/staff/${s.userId}`).subscribe({
      next: () => { this.toast.success('Staff member removed'); this.load(); },
      error: e => this.toast.error(errorMessage(e)),
    });
  }
}
