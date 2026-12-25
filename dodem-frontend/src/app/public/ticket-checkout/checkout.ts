import { HttpClient } from '@angular/common/http';
import { ZonedDatePipe } from '../../shared/pipes/zoned-date.pipe';
import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/authentication/auth.service';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { errorMessage } from '../../core/services/error.util';
import { Booking, CheckoutRequest, EventDto, PaymentInitiated, PaymentMethod } from '../../core/models/api.models';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { LoadingComponent } from '../../shared/components/ui';
import { IconComponent } from '../../shared/components/icon';

interface Line { ticketTypeId: number; name: string; quantity: number; unitPrice: number; }
interface Saved { reference: string; email: string; }

@Component({
  selector: 'dd-checkout',
  imports: [ZonedDatePipe, ReactiveFormsModule, RouterLink, MoneyPipe, LoadingComponent, IconComponent],
  template: `
  @if (loading()) {<dd-loading/>}
  @else if (loadError()) {<div class="page"><div class="dd-card center" role="alert"><h3>We couldn't start checkout</h3><p>{{ loadError() }}</p><a class="dd-btn" [routerLink]="['/events', id()]">Back to event</a></div></div>}
  @else if (event(); as e) {
  <div class="page">
    <a class="back" [routerLink]="['/events', e.id]">&larr; Back to event</a>
    <h1>Checkout</h1>
    <ol class="steps" aria-label="Checkout progress"><li [class.on]="!booking()">1. Your details</li><li [class.on]="!!booking()">2. Payment</li></ol>
    <div class="grid">
      <div class="left">
        @if (expired()) {
          <div class="dd-card center" role="alert"><h3>Your reservation has expired</h3><p>The tickets were released so others can buy them. You can start again.</p><a class="dd-btn" [routerLink]="['/events', e.id]">Start again</a></div>
        } @else if (!booking()) {
          <form class="dd-card" [formGroup]="form" (ngSubmit)="reserve()" novalidate>
            <h2>Your details</h2>
            @if (formError()) {<div class="alert" role="alert">{{ formError() }}</div>}
            <div class="row">
              <div class="f"><label for="cn">Full name</label><input id="cn" formControlName="name" autocomplete="name"/>@if (bad('name')) {<div class="err">Enter your full name</div>}</div>
              <div class="f"><label for="ce">Email</label><input id="ce" type="email" formControlName="email" autocomplete="email"/>@if (bad('email')) {<div class="err">Enter a valid email address</div>}<small>Your tickets are sent here.</small></div>
              <div class="f"><label for="cp">Phone</label><input id="cp" type="tel" formControlName="phone" autocomplete="tel" placeholder="+233 24 000 0000"/>@if (bad('phone')) {<div class="err">Enter a valid phone number (7-20 digits)</div>}</div>
            </div>
            <div class="ah"><h2>Attendees</h2><button type="button" class="link" (click)="sameAsBuyer()">Use my details for all tickets</button></div>
            <div formArrayName="attendees">
              @for (g of attendees.controls; track $index) {
                <div class="att" [formGroupName]="$index">
                  <strong>Ticket {{ $index + 1 }} <small>· {{ attendeeLabels()[$index] }}</small></strong>
                  <div class="row2">
                    <div class="f"><label [for]="'an'+$index">Attendee name</label><input [id]="'an'+$index" formControlName="name"/>@if (abad($index,'name')) {<div class="err">Attendee name is required</div>}</div>
                    <div class="f"><label [for]="'ae'+$index">Attendee email (optional)</label><input [id]="'ae'+$index" type="email" formControlName="email"/>@if (abad($index,'email')) {<div class="err">Enter a valid email</div>}</div>
                  </div>
                </div>
              }
            </div>
            <button class="dd-btn full" type="submit" [disabled]="busy()">{{ busy() ? 'Reserving…' : (total() === 0 ? 'Confirm free booking' : 'Continue to payment') }}</button>
          </form>
        } @else if (booking(); as b) {
          <div class="dd-card">
            <div class="hold" [class.warn]="remaining() < 120"><dd-icon name="clock" [size]="18"/>Tickets held for <strong>{{ clock() }}</strong>. Reference <strong>{{ b.reference }}</strong></div>
            <h2>Payment</h2>
            @if (payError()) {<div class="alert" role="alert">{{ payError() }}</div>}
            @if (!initiated()) {
              @if (methodsLoading()) {<dd-loading/>}
              @else if (!methods().length) {<p class="muted">No payment methods are available right now. Please try again shortly.</p>}
              @else {
                <fieldset class="methods"><legend>Payment method</legend>
                  @for (m of methods(); track m.id) {<label class="m" [class.on]="method()===m.id"><input type="radio" name="pm" [checked]="method()===m.id" (change)="method.set(m.id)"/>{{ m.label }}</label>}
                </fieldset>
                @if (needsPhone()) {<div class="f"><label for="mp">Mobile money number</label><input id="mp" type="tel" [value]="payPhone()" (input)="payPhone.set($any($event.target).value)" placeholder="+233 24 000 0000"/></div>}
                <button class="dd-btn full" type="button" (click)="pay()" [disabled]="busy() || !method()">{{ busy() ? 'Processing…' : 'Pay ' + (b.totalAmount | money:b.currency) }}</button>
              }
            } @else if (initiated(); as p) {
              @if (p.provider === 'sandbox') {
                <div class="sandbox"><strong>Test mode (sandbox)</strong><p>No real money is charged. Simulate the customer's response on the payment gateway:</p>
                  <div class="btns"><button class="dd-btn ok" type="button" (click)="sandbox(true)" [disabled]="busy()">Approve payment</button><button class="dd-btn bad" type="button" (click)="sandbox(false)" [disabled]="busy()">Decline payment</button></div></div>
              } @else {
                @if (p.instructions) {<div class="sandbox"><p>{{ p.instructions }}</p></div>}
                @if (p.redirectUrl) {<a class="dd-btn full" [href]="p.redirectUrl" target="_blank" rel="noopener">Open payment page</a>}
              }
              <p class="muted"><dd-icon name="refresh" [size]="14"/> Waiting for payment confirmation…
                <button class="link" type="button" (click)="verify(true)" [disabled]="busy()">Check now</button> · <button class="link" type="button" (click)="cancelAttempt()">Use another method</button></p>
            }
          </div>
        }
      </div>

      <aside class="dd-card sum">
        <h2>Order summary</h2>
        <div class="ev"><strong>{{ e.title }}</strong><small>{{ e.startAt | zdate:'EEE, MMM d, y · h:mm a z':e.timezone }}</small><small>{{ e.venueName || e.location }}</small></div>
        @for (l of displayLines(); track l.ticketTypeId) {<div class="ln"><span>{{ l.quantity }} × {{ l.name }}</span><span>{{ l.quantity * l.unitPrice | money:currency() }}</span></div>}
        @if (booking(); as b) {
          <div class="ln"><span>Subtotal</span><span>{{ b.subtotal | money:b.currency }}</span></div>
          @if (b.fees > 0) {<div class="ln"><span>Fees</span><span>{{ b.fees | money:b.currency }}</span></div>}
          <div class="ln tot"><span>Total</span><span>{{ b.totalAmount | money:b.currency }}</span></div>
        } @else {
          <div class="ln"><span>Subtotal</span><span>{{ total() | money:currency() }}</span></div>
          <div class="ln tot"><span>Total</span><span>{{ total() | money:currency() }}</span></div>
          <small class="muted">Final price (including any fees) is confirmed when your tickets are reserved.</small>
        }
      </aside>
    </div>
  </div>}`,
  styles: [`
    .page{max-width:1080px;margin:0 auto;padding:20px}.back{color:var(--dd-text-muted)}h1{margin:8px 0 14px;font-size:28px}h2{font-size:18px;margin-bottom:14px}
    .steps{display:flex;gap:10px;list-style:none;padding:0;margin:0 0 18px;flex-wrap:wrap}.steps li{padding:6px 14px;border-radius:999px;background:var(--dd-track);color:var(--dd-text-muted);font-weight:600;font-size:13px}.steps li.on{background:var(--dd-primary-strong);color:#fff}
    .grid{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:22px;align-items:start}.center{text-align:center;display:flex;flex-direction:column;gap:12px;align-items:center;margin-top:30px}
    .row{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:22px}.row2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:8px}
    .f{display:flex;flex-direction:column;gap:4px;min-width:0}label,legend{font-weight:500;font-size:13px}
    input:not([type=radio]){border:1px solid var(--dd-border);border-radius:10px;padding:10px 12px;font:inherit;min-height:42px;background:var(--dd-surface);min-width:0;width:100%}
    input:focus{outline:2px solid var(--dd-primary);outline-offset:0}input.ng-invalid.ng-touched{border-color:var(--dd-danger)}
    .err{color:var(--dd-danger-text);font-size:12px}small,.muted{color:var(--dd-text-muted)}.alert{background:var(--dd-danger-soft);color:var(--dd-danger-text);border-radius:10px;padding:10px 14px;margin-bottom:14px;font-weight:500}
    .ah{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.att{background:var(--dd-surface-2);border:1px solid var(--dd-border);border-radius:12px;padding:12px;margin-bottom:10px}
    .link{background:none;border:0;color:var(--dd-primary-text);font-weight:600;padding:8px 4px;min-height:40px}.full{width:100%;margin-top:14px;display:block;text-align:center;line-height:1.9}.dd-btn:disabled{opacity:.55;cursor:not-allowed}
    .hold{display:flex;gap:8px;align-items:center;background:var(--dd-primary-soft);border-radius:10px;padding:10px 14px;margin-bottom:16px;flex-wrap:wrap}.hold.warn{background:var(--dd-danger-soft);color:var(--dd-danger-text)}
    .methods{border:0;padding:0;margin:0 0 12px;display:grid;gap:8px}.m{display:flex;gap:10px;align-items:center;border:1px solid var(--dd-border);border-radius:12px;padding:12px 14px;min-height:48px;cursor:pointer}.m.on{border-color:var(--dd-primary);background:var(--dd-primary-soft)}
    .sandbox{background:var(--dd-surface-2);border:1px dashed #8aa0e6;border-radius:12px;padding:14px;margin-bottom:12px}.sandbox p{margin:6px 0 12px}.btns{display:flex;gap:10px;flex-wrap:wrap}
    .dd-btn.ok{background:var(--dd-success)}.dd-btn.bad{background:var(--dd-danger)}
    .sum{position:sticky;top:80px}.ev{display:grid;gap:2px;padding-bottom:12px;border-bottom:1px solid var(--dd-border);margin-bottom:10px}.ln{display:flex;justify-content:space-between;gap:10px;padding:5px 0}.tot{font-weight:700;font-size:17px;border-top:1px solid var(--dd-border);margin-top:6px;padding-top:10px}
    @media(max-width:860px){.grid{grid-template-columns:1fr}.sum{position:static;order:-1}.row{grid-template-columns:1fr}.row2{grid-template-columns:1fr}}`],
})
export class CheckoutComponent {
  id = input.required<string>();
  t = input<string>();
  private http = inject(HttpClient); private fb = inject(FormBuilder); private api = inject(ApiService); private router = inject(Router);
  private toast = inject(ToastService); private auth = inject(AuthService); private destroyRef = inject(DestroyRef);

  event = signal<EventDto | null>(null); loading = signal(true); loadError = signal('');
  lines = signal<Line[]>([]); currency = signal('USD');
  booking = signal<Booking | null>(null); busy = signal(false); formError = signal(''); payError = signal('');
  methods = signal<PaymentMethod[]>([]); methodsLoading = signal(false); method = signal(''); payPhone = signal('');
  initiated = signal<PaymentInitiated | null>(null); now = signal(Date.now());

  form: FormGroup = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.pattern(/^\+?[0-9 ()-]{7,20}$/)]],
    attendees: this.fb.array<FormGroup>([]),
  });
  get attendees() { return this.form.get('attendees') as FormArray<FormGroup>; }

  displayLines = computed(() => {
    const b = this.booking();
    return b ? b.items.map(i => ({ ticketTypeId: i.ticketTypeId, name: i.ticketTypeName, quantity: i.quantity, unitPrice: i.unitPrice })) : this.lines();
  });
  total = computed(() => this.lines().reduce((s, l) => s + l.quantity * l.unitPrice, 0));
  attendeeLabels = computed(() => this.lines().flatMap(l => Array.from({ length: l.quantity }, () => l.name)));
  remaining = computed(() => { const b = this.booking(); return b?.expiresAt && b.status === 'PENDING' ? Math.floor((new Date(b.expiresAt).getTime() - this.now()) / 1000) : Infinity; });
  expired = computed(() => this.remaining() <= 0 || this.booking()?.status === 'EXPIRED');
  clock = computed(() => { const r = Math.max(0, this.remaining()); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; });
  needsPhone = computed(() => /mobile|momo|mpesa|mtn|vodafone|airtel/i.test(this.method()));

  constructor() {
    const tick = setInterval(() => this.now.set(Date.now()), 1000);
    const poll = setInterval(() => { if (this.initiated() && !this.busy() && !this.expired()) this.verify(false); }, 4000);
    this.destroyRef.onDestroy(() => { clearInterval(tick); clearInterval(poll); });
    effect(() => this.init(this.id(), this.t()));
  }

  private key() { return 'dodem.checkout.' + this.id(); }
  private init(id: string, t?: string) {
    this.loading.set(true); this.loadError.set('');
    this.api.get<EventDto>(`/public/events/${id}`).subscribe({
      next: e => {
        this.event.set(e);
        this.currency.set(e.currency || this.currency());
        const saved = this.readSaved();
        if (saved) { this.resume(saved, e, t); return; }
        this.applySelection(e, t);
      },
      error: err => { this.loadError.set(errorMessage(err, 'This event could not be loaded.')); this.loading.set(false); },
    });
  }
  private readSaved(): Saved | null { try { return JSON.parse(sessionStorage.getItem(this.key()) ?? 'null'); } catch { return null; } }

  private applySelection(e: EventDto, t?: string) {
    if (e.lifecycle === 'CANCELLED' || e.lifecycle === 'COMPLETED' || !e.salesOpen) { this.loadError.set('Tickets for this event are not currently available.'); this.loading.set(false); return; }
    const lines: Line[] = [];
    for (const part of (t ?? '').split(',')) {
      const [tid, q] = part.split(':').map(Number);
      const tt = e.ticketTypes?.find(x => x.id === tid);
      if (!tt || !(q > 0)) continue;
      if (!tt.onSale || tt.available <= 0) continue;
      lines.push({ ticketTypeId: tt.id, name: tt.name, quantity: Math.min(q, tt.maxPerBooking, tt.available), unitPrice: tt.price });
    }
    if (!lines.length) { this.loadError.set('No tickets selected, or the selected tickets are no longer available. Please choose your tickets again.'); this.loading.set(false); return; }
    this.lines.set(lines);
    const u = this.auth.user();
    this.form.patchValue({ name: u?.fullName ?? '', email: u?.email ?? '', phone: u?.phone ?? '' });
    this.attendees.clear();
    this.attendeeLabels().forEach(() => this.attendees.push(this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.maxLength(120)]], email: ['', Validators.email] })));
    if (u) this.sameAsBuyer();
    this.loading.set(false);
  }

  /** After a reload: continue the pending booking instead of reserving again. */
  private resume(s: Saved, e: EventDto, t?: string) {
    this.api.get<Booking>(`/public/bookings/${encodeURIComponent(s.reference)}`, { email: s.email }).subscribe({
      next: b => {
        if (b.status === 'CONFIRMED') { this.go(b.reference, b.customerEmail); return; }
        if (b.status === 'PENDING') { this.booking.set(b); this.form.patchValue({ email: b.customerEmail }); this.loading.set(false); this.loadMethods(); return; }
        sessionStorage.removeItem(this.key()); this.applySelection(e, t);
      },
      error: () => { sessionStorage.removeItem(this.key()); this.applySelection(e, t); },
    });
  }

  bad(c: string) { const x = this.form.get(c)!; return x.invalid && x.touched; }
  abad(i: number, c: string) { const x = this.attendees.at(i).get(c)!; return x.invalid && x.touched; }
  sameAsBuyer() {
    const { name, email } = this.form.getRawValue();
    this.attendees.controls.forEach(g => g.patchValue({ name, email }));
  }

  reserve() {
    this.form.markAllAsTouched();
    if (this.form.invalid) { this.formError.set('Please fix the highlighted fields.'); return; }
    this.formError.set(''); this.busy.set(true);
    const v = this.form.getRawValue();
    const body: CheckoutRequest = {
      eventId: Number(this.id()), items: this.lines().map(l => ({ ticketTypeId: l.ticketTypeId, quantity: l.quantity })),
      customerName: v.name.trim(), customerEmail: v.email.trim(), customerPhone: v.phone.trim(),
      attendees: v.attendees.map((a: { name: string; email: string }) => ({ name: a.name.trim(), email: a.email?.trim() || undefined })),
    };
    this.api.post<Booking>('/public/bookings', body).subscribe({
      next: b => {
        this.busy.set(false);
        if (b.status === 'CONFIRMED' || b.totalAmount === 0) { this.toast.success('Your booking is confirmed.'); this.go(b.reference, b.customerEmail); return; }
        sessionStorage.setItem(this.key(), JSON.stringify({ reference: b.reference, email: b.customerEmail } satisfies Saved));
        this.booking.set(b); this.loadMethods(); window.scrollTo({ top: 0, behavior: 'smooth' });
      },
      error: e => { this.busy.set(false); const m = errorMessage(e); this.formError.set(m); this.toast.error(m); },
    });
  }

  private loadMethods() {
    this.methodsLoading.set(true);
    this.api.get<PaymentMethod[]>('/public/payments/methods').subscribe({
      next: m => { this.methods.set(m); if (m.length === 1) this.method.set(m[0].id); this.methodsLoading.set(false); },
      error: e => { this.methodsLoading.set(false); this.toast.error(errorMessage(e)); },
    });
  }

  pay() {
    const b = this.booking(); if (!b || !this.method()) return;
    if (this.needsPhone() && this.payPhone().trim().length < 7) { this.payError.set('Enter the mobile money number to charge.'); return; }
    this.payError.set(''); this.busy.set(true);
    const key = `${b.reference}-${this.method()}-${Date.now()}`;
    this.http.post<PaymentInitiated>('/api/public/payments/initiate',
      { reference: b.reference, email: b.customerEmail, provider: this.method(), method: this.needsPhone() ? this.method() : undefined, phone: this.needsPhone() ? this.payPhone().trim() : undefined }, { headers: { 'Idempotency-Key': key } })
      .subscribe({
        next: p => { this.initiated.set(p); this.busy.set(false); if (p.provider !== 'sandbox') this.verify(false); },
        error: e => this.failPay(e),
      });
  }

  sandbox(success: boolean) {
    const p = this.initiated(); if (!p) return;
    this.busy.set(true);
    this.api.post<void>(`/public/payments/sandbox/${encodeURIComponent(p.providerRef)}/complete`, {}, { success }).subscribe({
      next: () => { this.busy.set(false); this.verify(true); },
      error: e => this.failPay(e),
    });
  }

  /** Asks the backend to check with the gateway; the client never decides a payment succeeded. */
  verify(manual: boolean) {
    const b = this.booking(); if (!b) return;
    if (manual) this.busy.set(true);
    this.api.post<Booking>('/public/payments/verify', { reference: b.reference, email: b.customerEmail }).subscribe({
      next: r => {
        this.busy.set(false);
        if (r.status === 'CONFIRMED' && r.paymentStatus === 'SUCCESSFUL') { this.toast.success('Payment received. Your tickets are ready.'); this.go(r.reference, r.customerEmail); return; }
        this.booking.set(r);
        if (r.status === 'EXPIRED' || r.status === 'CANCELLED') { this.initiated.set(null); return; }
        if (r.paymentStatus === 'FAILED') { this.initiated.set(null); this.payError.set('The payment was declined or failed. You can try again.'); this.toast.error('Payment failed.'); }
        else if (manual) this.toast.info('Payment is still pending.');
      },
      error: e => { this.busy.set(false); if (manual) this.toast.error(errorMessage(e)); },
    });
  }

  cancelAttempt() { this.initiated.set(null); }
  private failPay(e: unknown) { this.busy.set(false); const m = errorMessage(e); this.payError.set(m); this.toast.error(m); }
  private go(reference: string, email: string) {
    sessionStorage.removeItem(this.key());
    this.router.navigate(['/booking', reference], { queryParams: { email } });
  }
}
