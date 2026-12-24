import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/authentication/auth.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'dd-register',
  imports: [ReactiveFormsModule, RouterLink],
  styleUrl: './auth-form.scss',
  template: `<div class="wrap"><form class="card" [formGroup]="form" (ngSubmit)="submit()" novalidate>
    <h1>Create your account</h1><p class="sub">Book tickets, or host and manage your own events.</p>
    @if (error()) {<div class="alert" role="alert">{{ error() }}</div>}
    <div class="roles">
      <label><input type="radio" formControlName="role" value="ATTENDEE" /> I want to attend</label>
      <label><input type="radio" formControlName="role" value="ORGANIZER" /> I organize events</label>
    </div>
    <label for="n">Full name</label><input id="n" formControlName="fullName" autocomplete="name" />
    @if (bad('fullName')) {<div class="err">Your name is required</div>}
    <label for="e">Email</label><input id="e" type="email" formControlName="email" autocomplete="email" />
    @if (bad('email')) {<div class="err">Enter a valid email address</div>}
    <label for="p">Phone (optional)</label><input id="p" type="tel" formControlName="phone" autocomplete="tel" />
    <label for="pw">Password</label><input id="pw" type="password" formControlName="password" autocomplete="new-password" />
    @if (bad('password')) {<div class="err">Use at least 8 characters</div>}
    <button class="dd-btn" type="submit" [disabled]="busy()">{{ busy() ? 'Creating…' : 'Create account' }}</button>
    <p class="alt">Already registered? <a routerLink="/login">Sign in</a></p>
  </form></div>`,
})
export class RegisterComponent {
  private fb = inject(FormBuilder); private auth = inject(AuthService); private router = inject(Router); private toast = inject(ToastService);
  busy = signal(false); error = signal('');
  form = this.fb.nonNullable.group({
    role: ['ATTENDEE' as 'ATTENDEE' | 'ORGANIZER'], fullName: ['', [Validators.required, Validators.maxLength(150)]],
    email: ['', [Validators.required, Validators.email]], phone: [''], password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
  });
  bad(c: 'fullName' | 'email' | 'password') { const x = this.form.controls[c]; return x.touched && x.invalid; }

  submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.busy.set(true); this.error.set('');
    const v = this.form.getRawValue();
    this.auth.register({ ...v, phone: v.phone || undefined }).subscribe({
      next: r => { this.toast.success('Welcome to Do-Dem!'); this.router.navigateByUrl(this.auth.homeFor(r.user.role)); },
      error: e => { this.error.set(errorMessage(e)); this.busy.set(false); },
    });
  }
}
