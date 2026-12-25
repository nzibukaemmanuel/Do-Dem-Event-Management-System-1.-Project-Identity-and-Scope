import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/authentication/auth.service';
import { Role, User } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { EmptyStateComponent, LoadingComponent, SearchInputComponent } from '../../shared/components/ui';

@Component({
  selector: 'dd-users',
  imports: [FormsModule, EmptyStateComponent, LoadingComponent, SearchInputComponent],
  template: `
  <div class="toolbar"><dd-search-input placeholder="Search name or email" (search)="q.set($event.toLowerCase())"/>
    <div class="fld"><label for="rf">Role</label><select id="rf" [ngModel]="roleFilter()" (ngModelChange)="roleFilter.set($event)"><option value="">All roles</option>
      @for (r of roles; track r) {<option [value]="r">{{ r }}</option>}</select></div></div>
  @if (error()) {<div class="err-box">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  <div class="card flush">
    @if (loading()) {<dd-loading/>}
    @else if (!filtered().length) {<dd-empty icon="users" title="No users found" text="Try a different search."/>}
    @else {
      <div class="tbl-wrap collapse"><table class="tbl"><thead><tr><th>User</th><th>Role</th><th>Status</th><th class="num">Enabled</th></tr></thead><tbody>
        @for (u of filtered(); track u.id) {<tr><td><strong>{{ u.fullName }}</strong>@if (u.id === me()?.id) { <span class="sub">(you)</span>}<div class="sub">{{ u.email }}</div></td>
          <td><select class="inp rs" [class]="'r-' + u.role" [attr.aria-label]="'Role for ' + u.fullName" [ngModel]="u.role" (change)="changeRole(u, $event)">
            @for (r of roles; track r) {<option [value]="r">{{ r }}</option>}</select></td>
          <td><span class="st" [class.off]="!u.enabled">{{ u.enabled ? 'Active' : 'Disabled' }}</span></td>
          <td class="num"><button class="sw" role="switch" [attr.aria-checked]="u.enabled" [attr.aria-label]="(u.enabled ? 'Disable ' : 'Enable ') + u.fullName" [class.on]="u.enabled" (click)="toggle(u)"><span></span></button></td></tr>}
      </tbody></table></div>
      <div class="mcards">@for (u of filtered(); track u.id) {<div class="mcard"><div class="top"><div><strong>{{ u.fullName }}</strong><div class="sub">{{ u.email }}</div></div>
          <button class="sw" role="switch" [attr.aria-checked]="u.enabled" [attr.aria-label]="(u.enabled ? 'Disable ' : 'Enable ') + u.fullName" [class.on]="u.enabled" (click)="toggle(u)"><span></span></button></div>
        <select class="inp" [attr.aria-label]="'Role for ' + u.fullName" [ngModel]="u.role" (change)="changeRole(u, $event)">@for (r of roles; track r) {<option [value]="r">{{ r }}</option>}</select>
        <span class="st" [class.off]="!u.enabled">{{ u.enabled ? 'Active' : 'Disabled' }}</span></div>}</div>
    }
  </div>`,
  styles: [PAGE_CSS, `.rs{width:140px;font-weight:600}.st{font-size:12px;font-weight:600;color:var(--dd-success-text)}.st.off{color:var(--dd-danger-text)}
    .sw{width:48px;height:28px;border-radius:999px;border:0;background:#d4d4da;padding:3px;position:relative;transition:background .15s}.sw span{display:block;width:22px;height:22px;border-radius:50%;background:var(--dd-surface);transition:transform .15s}
    .sw.on{background:var(--dd-success)}.sw.on span{transform:translateX(20px)}`],
})
export class UsersComponent {
  private api = inject(ApiService); private toast = inject(ToastService); private confirm = inject(ConfirmService);
  me = inject(AuthService).user;
  roles: Role[] = ['ADMIN', 'ORGANIZER', 'STAFF', 'ATTENDEE'];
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
  private replace(u: User) { this.users.update(l => l.map(x => x.id === u.id ? u : x)); }
  async changeRole(u: User, ev: Event) {
    const el = ev.target as HTMLSelectElement; const role = el.value as Role;
    if (role === u.role) return;
    const ok = await this.confirm.ask({ title: 'Change role?', message: `${u.fullName} will become ${role}.`, confirmText: 'Change role' });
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
