import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/authentication/auth.service';
import { User } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { BadgeComponent, LoadingComponent } from '../../shared/components/ui';

const match = (g: AbstractControl): ValidationErrors | null =>
  g.get('newPassword')?.value === g.get('confirm')?.value ? null : { mismatch: true };

@Component({
  selector: 'dd-settings',
  imports: [ReactiveFormsModule, IconComponent, LoadingComponent, BadgeComponent],
  template: `
  <div class="wrap">
    @if (auth.user()?.mustChangePassword) {<div class="card" role="alert"><strong>Change your temporary password to continue.</strong> Enter it below as your current password.</div>}
    <section class="card"><h3>Profile</h3>
      @if (loading()) {<dd-loading/>} @else {
      <form [formGroup]="profile" (ngSubmit)="saveProfile()" novalidate class="form">
        <div class="fld"><label for="em">Email</label><input id="em" type="email" [value]="email()" readonly disabled/></div>
        <div class="fld"><label>Role</label><div><dd-badge [value]="auth.role()"/></div></div>
        <div class="fld"><label for="fn">Full name</label><input id="fn" formControlName="fullName" autocomplete="name" [class.bad]="bad(profile,'fullName')"/>
          @if (bad(profile,'fullName')) {<span class="err">Full name is required (max 150 characters).</span>}</div>
        <div class="fld"><label for="ph">Phone</label><input id="ph" type="tel" formControlName="phone" autocomplete="tel" [class.bad]="bad(profile,'phone')"/>
          @if (bad(profile,'phone')) {<span class="err">Phone can be at most 30 characters.</span>}</div>
        <div class="row end"><button class="btn" [disabled]="savingProfile()">{{ savingProfile() ? 'Saving…' : 'Save changes' }}</button></div>
      </form>}
    </section>
    <section class="card"><h3>Change password</h3>
      <form [formGroup]="pw" (ngSubmit)="savePassword()" novalidate class="form">
        <div class="fld"><label for="cp">Current password</label><input id="cp" type="password" formControlName="currentPassword" autocomplete="current-password" [class.bad]="bad(pw,'currentPassword')"/>
          @if (bad(pw,'currentPassword')) {<span class="err">Enter your current password.</span>}</div>
        <div class="fld"><label for="np">New password</label><input id="np" type="password" formControlName="newPassword" autocomplete="new-password" [class.bad]="bad(pw,'newPassword')"/>
          @if (bad(pw,'newPassword')) {<span class="err">Use 8 to 72 characters.</span>}</div>
        <div class="fld"><label for="cf">Confirm new password</label><input id="cf" type="password" formControlName="confirm" autocomplete="new-password" [class.bad]="pw.hasError('mismatch') && pw.controls.confirm.touched"/>
          @if (pw.hasError('mismatch') && pw.controls.confirm.touched) {<span class="err">Passwords do not match.</span>}</div>
        <div class="row end"><button class="btn" [disabled]="savingPw()">{{ savingPw() ? 'Updating…' : 'Update password' }}</button></div>
      </form>
    </section>
    <section class="card so"><div><h3>Sign out</h3><p class="muted">End your session on this device.</p></div>
      <button class="btn danger" (click)="auth.logout()"><dd-icon name="logout" [size]="16"/>Sign out</button></section>
  </div>`,
  styles: [PAGE_CSS, `.wrap{display:grid;gap:16px;max-width:640px}.form{display:flex;flex-direction:column;gap:14px}.end{justify-content:flex-end}
    .so{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.so h3{margin:0}.so p{margin:4px 0 0}input[readonly]{background:var(--dd-surface-2)}`],
})
export class SettingsComponent {
  auth = inject(AuthService); private router = inject(Router); private api = inject(ApiService); private toast = inject(ToastService); private fb = inject(FormBuilder);
  loading = signal(true); savingProfile = signal(false); savingPw = signal(false); email = signal(this.auth.user()?.email ?? '');
  profile = this.fb.nonNullable.group({ fullName: ['', [Validators.required, Validators.maxLength(150)]], phone: ['', Validators.maxLength(30)] });
  pw = this.fb.nonNullable.group({
    currentPassword: ['', Validators.required], newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]], confirm: ['', Validators.required],
  }, { validators: match });

  constructor() {
    this.api.get<User>('/users/me').subscribe({
      next: u => { this.email.set(u.email); this.profile.patchValue({ fullName: u.fullName, phone: u.phone ?? '' }); this.loading.set(false); },
      error: e => { this.loading.set(false); this.toast.error(errorMessage(e)); },
    });
  }
  bad(g: { controls: Record<string, AbstractControl> }, n: string) { const c = g.controls[n]; return c.invalid && (c.touched || c.dirty); }
  saveProfile() {
    if (this.profile.invalid) { this.profile.markAllAsTouched(); return; }
    const v = this.profile.getRawValue();
    this.savingProfile.set(true);
    this.api.put<User>('/users/me', { fullName: v.fullName.trim(), phone: v.phone.trim() || null }).subscribe({
      next: u => { this.savingProfile.set(false); this.auth.updateUser(u); this.toast.success('Profile updated.'); },
      error: e => { this.savingProfile.set(false); this.toast.error(errorMessage(e)); },
    });
  }
  savePassword() {
    if (this.pw.invalid) { this.pw.markAllAsTouched(); return; }
    const v = this.pw.getRawValue();
    this.savingPw.set(true);
    this.api.put('/users/me/password', { currentPassword: v.currentPassword, newPassword: v.newPassword }).subscribe({
      next: () => {
        this.savingPw.set(false); this.pw.reset(); this.toast.success('Password changed.');
        // a new token lifts the temporary-password restriction
        if (this.auth.user()?.mustChangePassword) this.auth.refresh().subscribe({
          next: r => this.router.navigateByUrl(this.auth.homeFor(r.user.role)),
          error: () => this.auth.logout(),
        });
      },
      error: e => { this.savingPw.set(false); this.toast.error(errorMessage(e)); },
    });
  }
}
