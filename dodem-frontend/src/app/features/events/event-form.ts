import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Category, CurrencyOverview, EventDto, EventRequest, Venue } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { LoadingComponent, ModalComponent } from '../../shared/components/ui';
import { allZones, browserZone, fromZonedInput, toZonedInput } from './event-helpers';

function endAfterStart(g: AbstractControl): ValidationErrors | null {
  const s = g.get('startAt')?.value, e = g.get('endAt')?.value;
  const errs: ValidationErrors = {};
  if (s && e && new Date(e) <= new Date(s)) errs['endBeforeStart'] = true;
  const ss = g.get('salesStartAt')?.value, se = g.get('salesEndAt')?.value;
  if (ss && se && new Date(se) <= new Date(ss)) errs['salesRange'] = true;
  return Object.keys(errs).length ? errs : null;
}

@Component({
  selector: 'dd-event-form',
  imports: [ReactiveFormsModule, RouterLink, LoadingComponent, ModalComponent],
  template: `
  @if (loading()) {<dd-loading/>}
  @else if (loadError()) {<div class="dd-card err" role="alert">{{ loadError() }} <a class="dd-btn dd-btn--ghost" routerLink="/app/events">Back to events</a></div>}
  @else {
  <form class="dd-card" [formGroup]="form" (ngSubmit)="save()" novalidate>
    <h2>{{ isEdit() ? 'Edit event' : 'Event details' }}</h2>
    @if (formError()) {<div class="alert" role="alert">{{ formError() }}</div>}

    <div class="grid">
      <div class="f full"><label for="ef-title">Title *</label>
        <input id="ef-title" formControlName="title" maxlength="200" [class.bad]="bad('title')" />
        @if (bad('title')) {<span class="e">{{ msg('title') }}</span>}</div>

      <div class="f full"><label for="ef-desc">Description</label>
        <textarea id="ef-desc" rows="5" formControlName="description" maxlength="10000"></textarea>
        @if (bad('description')) {<span class="e">{{ msg('description') }}</span>}</div>

      <div class="f"><label for="ef-cat">Category *</label>
        <select id="ef-cat" formControlName="categoryId" [class.bad]="bad('categoryId')">
          <option [ngValue]="null">Select a category</option>
          @for (c of categories(); track c.id) {<option [ngValue]="c.id">{{ c.name }}</option>}
        </select>
        @if (bad('categoryId')) {<span class="e">{{ msg('categoryId') }}</span>}</div>

      <div class="f"><label for="ef-venue">Venue</label>
        <div class="row"><select id="ef-venue" formControlName="venueId">
          <option [ngValue]="null">No venue</option>
          @for (v of venues(); track v.id) {<option [ngValue]="v.id">{{ v.name }} - {{ v.city }}</option>}
        </select><button type="button" class="dd-btn dd-btn--ghost" (click)="venueOpen.set(true)">Add venue</button></div></div>

      <div class="f full"><label for="ef-loc">Location / address</label>
        <input id="ef-loc" formControlName="location" maxlength="255" placeholder="e.g. Main Hall, 12 Example Street" />
        @if (bad('location')) {<span class="e">{{ msg('location') }}</span>}</div>

      <div class="f"><label for="ef-tz">Time zone *</label>
        <select id="ef-tz" formControlName="timezone">@for (z of zones; track z) {<option [value]="z">{{ z }}</option>}</select>
        <span class="hint">Start and end times below are in this time zone; attendees see them in it too.</span></div>

      <div class="f"><label for="ef-cur">Currency</label>
        <select id="ef-cur" formControlName="currency"><option value="">Platform default ({{ currencies().base }})</option>@for (r of currencies().rates; track r.currency) {<option [value]="r.currency">{{ r.currency }}</option>}</select>
        <span class="hint">@if (isEdit()) {Cannot be changed once the event has bookings. }Only currencies an administrator has priced are listed.</span></div>

      <div class="f"><label for="ef-start">Starts *</label>
        <input id="ef-start" type="datetime-local" formControlName="startAt" [class.bad]="bad('startAt')" />
        @if (bad('startAt')) {<span class="e">{{ msg('startAt') }}</span>}</div>
      <div class="f"><label for="ef-end">Ends *</label>
        <input id="ef-end" type="datetime-local" formControlName="endAt" [class.bad]="bad('endAt') || endBad()" />
        @if (bad('endAt')) {<span class="e">{{ msg('endAt') }}</span>}
        @else if (endBad()) {<span class="e">End must be after the start.</span>}</div>

      <div class="f"><label for="ef-cap">Capacity *</label>
        <input id="ef-cap" type="number" min="1" max="1000000" formControlName="capacity" [class.bad]="bad('capacity')" />
        @if (bad('capacity')) {<span class="e">{{ msg('capacity') }}</span>}</div>
      <div class="f chk"><label><input type="checkbox" formControlName="featured" /> Featured event (highlighted on the public page)</label></div>

      <div class="f"><label for="ef-ss">Ticket sales start</label>
        <input id="ef-ss" type="datetime-local" formControlName="salesStartAt" /></div>
      <div class="f"><label for="ef-se">Ticket sales end</label>
        <input id="ef-se" type="datetime-local" formControlName="salesEndAt" [class.bad]="salesBad()" />
        @if (salesBad()) {<span class="e">Sales end must be after sales start.</span>}</div>

      <div class="f full"><label for="ef-pol">Cancellation policy</label>
        <textarea id="ef-pol" rows="3" formControlName="cancellationPolicy" maxlength="5000" placeholder="e.g. Full refund up to 48 hours before the event"></textarea></div>

      <div class="f full"><label for="ef-banner">Banner image</label>
        <input id="ef-banner" formControlName="bannerUrl" maxlength="500" placeholder="https://... image URL" />
        <div class="up"><span>or upload a file</span>
          <input type="file" accept="image/*" aria-label="Upload banner image" (change)="pick($event)" />
          @if (file()) {<small>{{ file()!.name }} will be uploaded when you save.</small>}</div>
        @if (preview()) {<img class="prev" [src]="preview()" alt="Banner preview" />}</div>
    </div>

    <div class="actions">
      <a class="dd-btn dd-btn--ghost" [routerLink]="isEdit() ? ['/app/events', id()] : '/app/events'">Cancel</a>
      <button class="dd-btn" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : (isEdit() ? 'Save changes' : 'Create event') }}</button>
    </div>
  </form>
  }

  <dd-modal [open]="venueOpen()" title="Add venue" [width]="480" (closed)="venueOpen.set(false)">
    <form [formGroup]="venueForm" (ngSubmit)="addVenue()" novalidate class="vf">
      <label for="vf-name">Name *</label><input id="vf-name" formControlName="name" maxlength="150" />
      @if (venueTried() && venueForm.controls.name.invalid) {<span class="e">Name is required.</span>}
      <label for="vf-addr">Address</label><input id="vf-addr" formControlName="address" maxlength="255" />
      <label for="vf-city">City *</label><input id="vf-city" formControlName="city" maxlength="100" />
      @if (venueTried() && venueForm.controls.city.invalid) {<span class="e">City is required.</span>}
      <label for="vf-country">Country</label><input id="vf-country" formControlName="country" maxlength="100" />
      <label for="vf-cap">Capacity</label><input id="vf-cap" type="number" min="1" formControlName="capacity" />
      <div class="actions"><button type="button" class="dd-btn dd-btn--ghost" (click)="venueOpen.set(false)">Cancel</button>
        <button class="dd-btn" type="submit" [disabled]="venueSaving()">{{ venueSaving() ? 'Saving…' : 'Add venue' }}</button></div>
    </form>
  </dd-modal>`,
  styles: [`
    :host{display:block;max-width:900px}h2{font-size:18px;margin-bottom:16px}.err{display:flex;gap:12px;align-items:center;flex-wrap:wrap;color:var(--dd-danger-text)}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.f{display:flex;flex-direction:column;gap:6px;min-width:0}.full{grid-column:1/-1}
    label{font-weight:600;font-size:13px}input:not([type=checkbox]):not([type=file]),select,textarea{width:100%;border:1px solid var(--dd-border);border-radius:10px;padding:10px 12px;font:inherit;background:var(--dd-surface);color:var(--dd-text);min-height:42px}
    input:focus,select:focus,textarea:focus{outline:2px solid var(--dd-primary-soft);border-color:var(--dd-primary)}
    .bad{border-color:var(--dd-danger)!important}.e{color:var(--dd-danger-text);font-size:12px}.alert{background:var(--dd-danger-soft);color:var(--dd-danger-text);padding:12px 14px;border-radius:10px;margin-bottom:14px}
    .row{display:flex;gap:8px}.row select{flex:1}.chk{justify-content:end}.chk label{display:flex;gap:8px;align-items:center;font-weight:500;min-height:42px}
    .up{display:flex;gap:10px;align-items:center;flex-wrap:wrap;color:var(--dd-text-muted)}.prev{max-height:180px;border-radius:12px;object-fit:cover;align-self:flex-start;max-width:100%}
    .actions{display:flex;justify-content:flex-end;gap:10px;margin-top:22px}a.dd-btn{display:inline-flex;align-items:center}.vf{display:flex;flex-direction:column;gap:8px}
    @media (max-width:700px){.grid{grid-template-columns:1fr}.actions{flex-direction:column-reverse}.actions .dd-btn{width:100%;justify-content:center}}
  `],
})
export class EventFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private api = inject(ApiService);
  private router = inject(Router);
  private toast = inject(ToastService);

  id = input<string>();
  date = input<string>();
  isEdit = computed(() => !!this.id());

  categories = signal<Category[]>([]);
  venues = signal<Venue[]>([]);
  loading = signal(false); loadError = signal(''); saving = signal(false); formError = signal('');
  file = signal<File | null>(null); preview = signal('');
  venueOpen = signal(false); venueSaving = signal(false); venueTried = signal(false);
  submitted = signal(false);

  form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    description: ['', Validators.maxLength(10000)],
    categoryId: this.fb.control<number | null>(null, Validators.required),
    venueId: this.fb.control<number | null>(null),
    location: ['', Validators.maxLength(255)],
    startAt: ['', Validators.required],
    endAt: ['', Validators.required],
    capacity: this.fb.control<number | null>(100, [Validators.required, Validators.min(1), Validators.max(1_000_000)]),
    salesStartAt: [''], salesEndAt: [''],
    cancellationPolicy: ['', Validators.maxLength(5000)],
    bannerUrl: ['', Validators.maxLength(500)],
    featured: [false],
    timezone: [browserZone(), Validators.required],
    currency: [''],
  }, { validators: endAfterStart });

  venueForm = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(150)]], address: [''], city: ['', [Validators.required, Validators.maxLength(100)]],
    country: [''], capacity: this.fb.control<number | null>(null),
  });

  currencies = signal<CurrencyOverview>({ base: '', rates: [], feedEnabled: false });
  zones = (() => { const z = allZones(); const b = browserZone(); return z.includes(b) ? z : [b, ...z]; })();
  ngOnInit() {
    this.api.get<CurrencyOverview>('/currencies').subscribe({ next: c => this.currencies.set(c), error: () => undefined });
    this.api.get<Category[]>('/public/categories').subscribe({ next: c => this.categories.set(c), error: e => this.toast.error(errorMessage(e, 'Could not load categories.')) });
    this.api.get<Venue[]>('/public/venues').subscribe({ next: v => this.venues.set(v), error: () => undefined });
    this.form.controls.bannerUrl.valueChanges.subscribe(v => { if (!this.file()) this.preview.set(v ?? ''); });

    const id = this.id();
    if (id) {
      this.loading.set(true);
      this.api.get<EventDto>(`/events/${id}`).subscribe({
        next: e => {
          this.form.patchValue({
            title: e.title, description: e.description ?? '', categoryId: e.categoryId, venueId: e.venueId ?? null, location: e.location ?? '',
            startAt: toZonedInput(e.startAt, e.timezone || 'UTC'), endAt: toZonedInput(e.endAt, e.timezone || 'UTC'), capacity: e.capacity,
            salesStartAt: toZonedInput(e.salesStartAt, e.timezone || 'UTC'), salesEndAt: toZonedInput(e.salesEndAt, e.timezone || 'UTC'),
            cancellationPolicy: e.cancellationPolicy ?? '', bannerUrl: e.bannerUrl ?? '', featured: e.featured, timezone: e.timezone || 'UTC', currency: e.currency || '',
          });
          this.preview.set(e.bannerUrl ?? '');
          this.loading.set(false);
        },
        error: e => { this.loadError.set(errorMessage(e, 'Could not load this event.')); this.loading.set(false); },
      });
    } else {
      const d = this.date();
      if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) this.form.patchValue({ startAt: `${d}T18:00`, endAt: `${d}T21:00` });
    }
  }

  bad(n: string) { const c = this.form.get(n); return !!c && c.invalid && (c.touched || this.submitted()); }
  endBad() { return !!this.form.errors?.['endBeforeStart'] && (this.form.controls.endAt.touched || this.submitted()); }
  salesBad() { return !!this.form.errors?.['salesRange']; }
  msg(n: string): string {
    const c = this.form.get(n); const e = c?.errors; if (!e) return '';
    if (e['server']) return e['server'];
    if (e['required']) return 'This field is required.';
    if (e['maxlength']) return `Maximum ${e['maxlength'].requiredLength} characters.`;
    if (e['min']) return `Must be at least ${e['min'].min}.`;
    if (e['max']) return `Must be at most ${e['max'].max}.`;
    return 'Invalid value.';
  }

  pick(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0] ?? null;
    if (f && f.size > 10 * 1024 * 1024) { this.toast.error('Image must be 10 MB or smaller.'); (ev.target as HTMLInputElement).value = ''; return; }
    this.file.set(f);
    if (f) { const r = new FileReader(); r.onload = () => this.preview.set(String(r.result)); r.readAsDataURL(f); }
    else this.preview.set(this.form.controls.bannerUrl.value ?? '');
  }

  save() {
    this.submitted.set(true); this.formError.set('');
    if (this.form.invalid) { this.form.markAllAsTouched(); this.formError.set('Please fix the highlighted fields.'); return; }
    const v = this.form.getRawValue();
    const body: EventRequest = {
      title: v.title!.trim(), description: v.description || undefined, categoryId: v.categoryId!, venueId: v.venueId,
      location: v.location || undefined, startAt: fromZonedInput(v.startAt, v.timezone!)!, endAt: fromZonedInput(v.endAt, v.timezone!)!, capacity: Number(v.capacity),
      salesStartAt: fromZonedInput(v.salesStartAt, v.timezone!), salesEndAt: fromZonedInput(v.salesEndAt, v.timezone!),
      cancellationPolicy: v.cancellationPolicy || undefined, bannerUrl: v.bannerUrl || undefined, featured: !!v.featured, timezone: v.timezone!, currency: v.currency || undefined,
    };
    this.saving.set(true);
    const req = this.isEdit() ? this.api.put<EventDto>(`/events/${this.id()}`, body) : this.api.post<EventDto>('/events', body);
    req.subscribe({
      next: ev => {
        const f = this.file();
        if (!f) return this.done(ev.id);
        const fd = new FormData(); fd.append('file', f);
        this.api.upload<EventDto>(`/events/${ev.id}/banner`, fd).subscribe({
          next: () => this.done(ev.id),
          error: e => { this.toast.error('Event saved, but the banner upload failed: ' + errorMessage(e)); this.done(ev.id, false); },
        });
      },
      error: e => { this.saving.set(false); this.showServerErrors(e); },
    });
  }
  private done(id: number, toast = true) {
    this.saving.set(false);
    if (toast) this.toast.success(this.isEdit() ? 'Event updated' : 'Event created');
    this.router.navigate(['/app/events', id]);
  }
  private showServerErrors(e: unknown) {
    this.formError.set(errorMessage(e, 'Could not save the event.'));
    const errs = e instanceof HttpErrorResponse ? e.error?.errors : null;
    if (errs) for (const [k, m] of Object.entries<string>(errs)) this.form.get(k)?.setErrors({ server: m });
  }

  addVenue() {
    this.venueTried.set(true);
    if (this.venueForm.invalid) return;
    const v = this.venueForm.getRawValue();
    this.venueSaving.set(true);
    this.api.post<Venue>('/venues', { name: v.name, address: v.address || undefined, city: v.city, country: v.country || undefined, capacity: v.capacity || undefined }).subscribe({
      next: ven => {
        this.venues.update(l => [...l, ven].sort((a, b) => a.name.localeCompare(b.name)));
        this.form.patchValue({ venueId: ven.id });
        if (!this.form.controls.location.value) this.form.patchValue({ location: [ven.name, ven.address, ven.city].filter(Boolean).join(', ') });
        this.venueForm.reset(); this.venueTried.set(false); this.venueSaving.set(false); this.venueOpen.set(false);
        this.toast.success('Venue added');
      },
      error: e => { this.venueSaving.set(false); this.toast.error(errorMessage(e)); },
    });
  }
}
