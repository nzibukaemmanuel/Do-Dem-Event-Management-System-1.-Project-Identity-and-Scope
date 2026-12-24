import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/authentication/auth.service';
import { errorMessage } from '../../core/services/error.util';

@Component({
  selector: 'dd-login',
  imports: [ReactiveFormsModule, RouterLink],
  styleUrl: './auth-form.scss',
  template: `<div class="wrap"><form class="card" [formGroup]="form" (ngSubmit)="submit()" novalidate>
    <h1>Welcome back</h1><p class="sub">Sign in to manage events or view your tickets.</p>
    @if (error()) {<div class="alert" role="alert">{{ error() }}</div>}
    <label for="email">Email</label><input id="email" type="email" formControlName="email" autocomplete="email" />
    @if (form.controls.email.touched && form.controls.email.invalid) {<div class="err">Enter a valid email address</div>}
    <label for="pw">Password</label><input id="pw" type="password" formControlName="password" autocomplete="current-password" />
    @if (form.controls.password.touched && form.controls.password.invalid) {<div class="err">Password is required</div>}
    <button class="dd-btn" type="submit" [disabled]="busy()">{{ busy() ? 'Signing in…' : 'Sign in' }}</button>
    <p class="alt">New to Do-Dem? <a routerLink="/register">Create an account</a></p>
  </form></div>`,
})
export class LoginComponent {
  private fb = inject(FormBuilder); private auth = inject(AuthService); private router = inject(Router);
  returnUrl = input<string>();
  busy = signal(false); error = signal('');
  form = this.fb.nonNullable.group({ email: ['', [Validators.required, Validators.email]], password: ['', Validators.required] });

  submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.busy.set(true); this.error.set('');
    const { email, password } = this.form.getRawValue();
    this.auth.login(email, password).subscribe({
      next: r => this.router.navigateByUrl(this.safe(this.returnUrl()) ?? this.auth.homeFor(r.user.role)),
      error: e => { this.error.set(errorMessage(e)); this.busy.set(false); },
    });
  }
  /** Only follow same-site relative return URLs. */
  private safe(u?: string) { return u && u.startsWith('/') && !u.startsWith('//') ? u : null; }
}
