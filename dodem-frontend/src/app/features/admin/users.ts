import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ROLE_HINTS, ROLE_LABELS, TEAM_ROLES } from '../../core/models/roles';
import { AuthService } from '../../core/authentication/auth.service';
import { CreatedStaff, Role, User } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { strongPassword } from '../../core/services/password';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { EmptyStateComponent, LoadingComponent, ModalComponent, SearchInputComponent } from '../../shared/components/ui';

@Component({
  selector: 'dd-users',
  imports: [FormsModule, ReactiveFormsModule, EmptyStateComponent, LoadingComponent, ModalComponent, SearchInputComponent],
  template: `
  <p class="intro">Your internal team. Clients are not listed here.</p>
  <div class="toolbar"><dd-search-input placeholder="Search name or email" (search)="q.set($event.toLowerCase())"/>
    <div class="fld"><label for="rf">Role</label><select id="rf" [ngModel]="roleFilter()" (ngModelChange)="roleFilter.set($event)"><option value="">All roles</option>
      @for (r of roles; track r) {<option [value]="r">{{ labels[r] }}</option>}</select></div>
    <button class="btn" (click)="openNew()">Add staff member</button></div>
  @if (error()) {<div class="err-box">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  <div class="card flush">
    @if (loading()) {<dd-loading/>}
    @else if (!filtered().length) {<dd-empty icon="users" title="No team members found" text="Try a different search."/>}
    @else {
      <div class="tbl-wrap collapse"><table class="tbl"><thead><tr><th>User</th><th>Email</th><th>Role</th><th>Change role</th><th>Status</th><th class="num">Enabled</th></tr></thead><tbody>
        @for (u of filtered(); track u.id) {<tr><td><strong>{{ u.fullName }}</strong>@if (u.id === me()?.id) { <span class="sub">(you)</span>}</td>
          <td>{{ u.email }}</td>
          <td><strong>{{ labels[u.role] }}</strong></td>
          <td><select class="inp rs" [class]="'r-' + u.role" [disabled]="u.id === me()?.id" [attr.aria-label]="'Change role for ' + u.fullName" [ngModel]="u.role" (change)="changeRole(u, $event)">
            @for (r of roles; track r) {<option [value]="r">{{ labels[r] }}</option>}</select></td>
          <td><span class="st" [class.off]="!u.enabled">{{ u.enabled ? 'Active' : 'Disabled' }}</span></td>
          <td class="num"><button class="sw" role="switch" [attr.aria-checked]="u.enabled" [attr.aria-label]="(u.enabled ? 'Disable ' : 'Enable ') + u.fullName" [class.on]="u.enabled" (click)="toggle(u)"><span></span></button></td></tr>}
      </tbody></table></div>
      <div class="mcards">@for (u of filtered(); track u.id) {<div class="mcard"><div class="top"><div><strong>{{ u.fullName }}</strong><div class="sub">{{ u.email }}</div></div>
          <button class="sw" role="switch" [attr.aria-checked]="u.enabled" [attr.aria-label]="(u.enabled ? 'Disable ' : 'Enable ') + u.fullName" [class.on]="u.enabled" (click)="toggle(u)"><span></span></button></div>
        <div class="sub">Role: <strong>{{ labels[u.role] }}</strong></div>
        <select class="inp" [disabled]="u.id === me()?.id" [attr.aria-label]="'Role for ' + u.fullName" [ngModel]="u.role" (change)="changeRole(u, $event)">@for (r of roles; track r) {<option [value]="r">{{ labels[r] }}</option>}</select>
        <span class="st" [class.off]="!u.enabled">{{ u.enabled ? 'Active' : 'Disabled' }}</span></div>}</div>
    }
  </div>

  <dd-modal [open]="formOpen()" title="Add staff member" [width]="480" (closed)="formOpen.set(false)">
    <form [formGroup]="f" (ngSubmit)="save()" class="form" novalidate>
      <div class="fld"><label for="sf-nm">Full name *</label><input id="sf-nm" class="inp" maxlength="150" formControlName="fullName" [class.bad]="bad('fullName')"/>
        @if (bad('fullName')) {<span class="err">The name is required.</span>}</div>
      <div class="fld"><label for="sf-em">Sign-in email *</label><input id="sf-em" class="inp" type="email" autocomplete="off" formControlName="email" [class.bad]="bad('email')"/>
        @if (bad('email')) {<span class="err">Enter a valid email address.</span>}</div>
      <div class="fld"><label for="sf-ph">Phone</label><input id="sf-ph" class="inp" type="tel" maxlength="30" formControlName="phone"/></div>
      <div class="fld"><label for="sf-rl">Role *</label><select id="sf-rl" class="inp" formControlName="role">
        @for (r of roles; track r) {<option [value]="r">{{ labels[r] }}</option>}</select>
        <span class="hint">{{ hints[f.controls.role.value] }}</span></div>
      <div class="fld"><label for="sf-pw">Temporary password *</label>
        <div class="pw"><input id="sf-pw" class="inp" formControlName="password" autocomplete="off" spellcheck="false" [class.bad]="bad('password')"/>
          <button type="button" class="btn ghost" (click)="regenerate()">Generate</button></div>
        @if (bad('password')) {<span class="err">Use at least 12 characters with upper and lower case letters, a number and a symbol.</span>}
        <span class="hint">They must change it the first time they sign in.</span></div>
      <div class="row end"><button type="button" class="btn plain" (click)="formOpen.set(false)">Cancel</button>
        <button class="btn" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Create account' }}</button></div>
    </form>
  </dd-modal>

  <dd-modal [open]="!!created()" title="Staff member added" [width]="480" (closed)="created.set(null)">
    @if (created(); as c) {
      <p>The account for <strong>{{ c.user.fullName }}</strong> is ready. Share these sign-in details with them. They must choose a new password when they first sign in. This one is shown only now.</p>
      <dl class="cred"><dt>Email</dt><dd>{{ c.user.email }}</dd><dt>Temporary password</dt><dd><code>{{ c.temporaryPassword }}</code></dd></dl>
      <div class="row end"><button class="btn ghost" (click)="copy(c)">Copy details</button><button class="btn" (click)="created.set(null)">Done</button></div>
    }
  </dd-modal>`,
  styles: [PAGE_CSS, `.intro{margin:0 0 14px;color:var(--dd-text-muted)}.form{display:flex;flex-direction:column;gap:14px}.end{justify-content:flex-end}.hint{font-size:12px;color:var(--dd-text-muted)}
    .pw{display:flex;gap:8px}.pw input{flex:1;min-width:0;font-family:monospace}
    .cred{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;background:var(--dd-bg);border-radius:12px;padding:14px;margin:12px 0 16px}.cred dt{font-weight:600}.cred dd{margin:0;word-break:break-all}
    .rs{width:220px;font-weight:600}.st{font-size:12px;font-weight:600;color:var(--dd-success-text)}.st.off{color:var(--dd-danger-text)}
    .sw{width:48px;height:28px;border-radius:999px;border:0;background:#d4d4da;padding:3px;position:relative;transition:background .15s}.sw span{display:block;width:22px;height:22px;border-radius:50%;background:var(--dd-surface);transition:transform .15s}
    .sw.on{background:var(--dd-success)}.sw.on span{transform:translateX(20px)}`],
})
export class UsersComponent {
  private api = inject(ApiService); private toast = inject(ToastService); private confirm = inject(ConfirmService);
  private fb = inject(FormBuilder);
  me = inject(AuthService).user;
  roles = TEAM_ROLES; labels = ROLE_LABELS; hints = ROLE_HINTS;
  formOpen = signal(false); busy = signal(false); created = signal<CreatedStaff | null>(null);
  f = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(150)]], email: ['', [Validators.required, Validators.email]],
    phone: [''], role: ['STAFF' as Role, Validators.required],
    password: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(72), Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).*$/)]],
  });
  users = signal<User[]>([]); q = signal(''); roleFilter = signal(''); loading = signal(true); error = signal('');
  filtered = computed(() => {
    const q = this.q(), r = this.roleFilter();
    return this.users().filter(u => (!r || u.role === r) && (!q || u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)));
  });
  constructor() { this.load(); }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<User[]>('/admin/users').subscribe({
      next: l => { this.users.set(l); this.loading.set(false); },
      error: e => { this.loading.set(false); this.error.set(errorMessage(e)); this.toast.error(errorMessage(e)); },
    });
  }
  bad(n: 'fullName' | 'email' | 'password') { const c = this.f.controls[n]; return c.invalid && (c.touched || c.dirty); }
  openNew() { this.f.reset(); this.regenerate(); this.formOpen.set(true); }
  regenerate() { this.f.controls.password.setValue(strongPassword()); }
  save() {
    if (this.f.invalid) { this.f.markAllAsTouched(); return; }
    this.busy.set(true);
    this.api.post<CreatedStaff>('/admin/users', this.f.getRawValue()).subscribe({
      next: r => { this.busy.set(false); this.formOpen.set(false); this.users.update(l => [...l, r.user]); this.created.set(r); },
      error: e => { this.busy.set(false); this.toast.error(errorMessage(e)); },
    });
  }
  copy(c: CreatedStaff) {
    navigator.clipboard?.writeText(`Do-Dem sign-in\nEmail: ${c.user.email}\nTemporary password: ${c.temporaryPassword}`)
      .then(() => this.toast.success('Details copied.'), () => this.toast.error('Could not copy. Select the text instead.'));
  }
  private replace(u: User) { this.users.update(l => l.map(x => x.id === u.id ? u : x)); }
  async changeRole(u: User, ev: Event) {
    const el = ev.target as HTMLSelectElement; const role = el.value as Role;
    if (role === u.role) return;
    const ok = await this.confirm.ask({ title: 'Change role?', message: `${u.fullName} will become ${ROLE_LABELS[role]}.`, confirmText: 'Change role' });
    if (!ok) { el.value = u.role; return; }
    this.api.put<User>(`/admin/users/${u.id}/role`, { role }).subscribe({
      next: n => { this.replace(n); this.toast.success('Role updated.'); },
      error: e => { el.value = u.role; this.toast.error(errorMessage(e)); },
    });
  }
  async toggle(u: User) {
    const enable = !u.enabled;
    const ok = await this.confirm.ask({ title: enable ? 'Enable account?' : 'Disable account?', message: enable ? `${u.fullName} will be able to sign in again.` : `${u.fullName} will no longer be able to sign in.`, confirmText: enable ? 'Enable' : 'Disable', danger: !enable });
    if (!ok) return;
    this.api.put<User>(`/admin/users/${u.id}/enabled`, { enabled: enable }).subscribe({
      next: n => { this.replace(n); this.toast.success(enable ? 'Account enabled.' : 'Account disabled.'); },
      error: e => this.toast.error(errorMessage(e)),
    });
  }
}
