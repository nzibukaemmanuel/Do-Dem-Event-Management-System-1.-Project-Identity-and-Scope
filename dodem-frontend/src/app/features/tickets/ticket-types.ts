import { ZonedDatePipe } from '../../shared/pipes/zoned-date.pipe';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { TicketType, TicketTypeRequest } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { EmptyStateComponent, LoadingComponent, ModalComponent } from '../../shared/components/ui';
import { IconComponent } from '../../shared/components/icon';
import { fromZonedInput, toZonedInput } from '../events/event-helpers';

function salesRange(g: AbstractControl): ValidationErrors | null {
  const a = g.get('salesStartAt')?.value, b = g.get('salesEndAt')?.value;
  return a && b && new Date(b) <= new Date(a) ? { salesRange: true } : null;
}

/** Ticket type management for one event (Tickets tab of the event detail page). */
@Component({
  selector: 'dd-ticket-types',
  imports: [ZonedDatePipe, ReactiveFormsModule, MoneyPipe, EmptyStateComponent, LoadingComponent, ModalComponent, IconComponent],
  template: `
  <div class="head"><h3>Ticket types</h3><button type="button" class="dd-btn" (click)="openForm()"><dd-icon name="plus" [size]="16"/> Add ticket type</button></div>
  @if (loading()) {<dd-loading/>}
  @else if (error()) {<div class="err" role="alert">{{ error() }} <button class="dd-btn dd-btn--ghost" (click)="load()">Retry</button></div>}
  @else if (!items().length) {<dd-empty icon="ticket" title="No ticket types yet" text="Add at least one ticket type so people can book this event."/>}
  @else {
    <div class="list">
      @for (t of items(); track t.id) {
        <article class="tt" [class.off]="!t.active">
          <div class="top">
            <div><h4>{{ t.name }}</h4>@if (t.description) {<p class="d">{{ t.description }}</p>}</div>
            <div class="price">{{ t.price === 0 ? 'Free' : (t.price | money:currency()) }}</div>
          </div>
          <div class="pb" role="progressbar" [attr.aria-valuenow]="pct(t)" aria-valuemin="0" aria-valuemax="100" aria-label="Sold">
            <i class="s" [style.width.%]="pct(t)"></i><i class="r" [style.width.%]="pctR(t)"></i></div>
          <dl>
            <div><dt>Total</dt><dd>{{ t.totalQuantity }}</dd></div><div><dt>Sold</dt><dd>{{ t.sold }}</dd></div>
            <div><dt>Reserved</dt><dd>{{ t.reserved }}</dd></div><div><dt>Available</dt><dd>{{ t.available }}</dd></div>
            <div><dt>Revenue</dt><dd>{{ t.revenue | money:currency() }}</dd></div>
          </dl>
          @if (t.salesStartAt || t.salesEndAt) {<p class="d">Sales: {{ t.salesStartAt ? (t.salesStartAt | zdate:'MMM d, y h:mm a':timezone()) : 'now' }} to {{ t.salesEndAt ? (t.salesEndAt | zdate:'MMM d, y h:mm a z':timezone()) : 'event start' }}</p>}
          <div class="foot">
            <label class="sw"><input type="checkbox" [checked]="t.active" (change)="toggle(t, $any($event.target).checked)" [disabled]="busy()===t.id" /> <span>{{ t.active ? 'Active' : 'Inactive' }}{{ t.active && !t.onSale ? ' (not on sale now)' : '' }}</span></label>
            <span class="btns"><button type="button" class="ib" (click)="openForm(t)" aria-label="Edit ticket type"><dd-icon name="edit" [size]="16"/></button>
              <button type="button" class="ib del" (click)="remove(t)" aria-label="Delete ticket type"><dd-icon name="trash" [size]="16"/></button></span>
          </div>
        </article>
      }
    </div>
  }

  <dd-modal [open]="formOpen()" [title]="editing() ? 'Edit ticket type' : 'New ticket type'" [width]="560" (closed)="formOpen.set(false)">
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      @if (formError()) {<div class="alert" role="alert">{{ formError() }}</div>}
      <label for="tt-name">Name *</label><input id="tt-name" formControlName="name" maxlength="100" [class.bad]="bad('name')" placeholder="e.g. General admission"/>
      @if (bad('name')) {<span class="e">Name is required.</span>}
      <label for="tt-desc">Description</label><textarea id="tt-desc" rows="2" formControlName="description" maxlength="500"></textarea>
      <div class="two">
        <div><label for="tt-price">Price ({{ currency() }}) *</label><input id="tt-price" type="number" min="0" step="0.01" formControlName="price" [class.bad]="bad('price')"/>
          @if (bad('price')) {<span class="e">Enter a price of 0 or more.</span>}</div>
        <div><label for="tt-qty">Quantity *</label><input id="tt-qty" type="number" min="1" step="1" formControlName="totalQuantity" [class.bad]="bad('totalQuantity')"/>
          @if (bad('totalQuantity')) {<span class="e">Quantity must be at least 1.</span>}</div>
      </div>
      <label for="tt-max">Max per booking *</label><input id="tt-max" type="number" min="1" step="1" formControlName="maxPerBooking" [class.bad]="bad('maxPerBooking')"/>
      @if (bad('maxPerBooking')) {<span class="e">Must be at least 1.</span>}
      <div class="two">
        <div><label for="tt-ss">Sales start</label><input id="tt-ss" type="datetime-local" formControlName="salesStartAt"/></div>
        <div><label for="tt-se">Sales end</label><input id="tt-se" type="datetime-local" formControlName="salesEndAt" [class.bad]="form.errors?.['salesRange']"/>
          @if (form.errors?.['salesRange']) {<span class="e">Must be after sales start.</span>}</div>
      </div>
      <label class="sw"><input type="checkbox" formControlName="active"/> <span>Active (available for sale)</span></label>
      <div class="actions"><button type="button" class="dd-btn dd-btn--ghost" (click)="formOpen.set(false)">Cancel</button>
        <button class="dd-btn" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : (editing() ? 'Save changes' : 'Add ticket type') }}</button></div>
    </form>
  </dd-modal>`,
  styles: [`
    .head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap}.head h3{font-size:16px}
    .head .dd-btn{display:inline-flex;gap:6px;align-items:center}.err{color:var(--dd-danger-text);padding:20px;text-align:center}
    .list{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
    .tt{border:1px solid var(--dd-border);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:10px;min-width:0}.tt.off{opacity:.7}
    .top{display:flex;justify-content:space-between;gap:10px}h4{font-size:15px}.price{font-weight:700;color:var(--dd-primary-text);white-space:nowrap}.d{color:var(--dd-text-muted);font-size:12.5px;margin:2px 0 0}
    .pb{height:8px;background:var(--dd-track);border-radius:99px;overflow:hidden;display:flex}.pb .s{background:var(--dd-primary)}.pb .r{background:var(--dd-navy)}
    dl{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:0;text-align:center}dt{font-size:11px;color:var(--dd-text-muted)}dd{margin:0;font-weight:700;font-size:13px;overflow-wrap:anywhere}
    .foot{display:flex;justify-content:space-between;align-items:center;gap:8px}.btns{display:flex;gap:6px}
    .ib{width:40px;height:40px;border-radius:50%;border:1px solid var(--dd-border);background:var(--dd-surface);display:grid;place-items:center}.ib.del{color:var(--dd-danger-text)}
    .sw{display:flex;gap:8px;align-items:center;min-height:40px;font-weight:500}
    form{display:flex;flex-direction:column;gap:8px}label{font-weight:600;font-size:13px;margin-top:4px}
    input:not([type=checkbox]),textarea{width:100%;border:1px solid var(--dd-border);border-radius:10px;padding:10px 12px;font:inherit;min-height:42px}
    .two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.bad{border-color:var(--dd-danger)!important}.e{color:var(--dd-danger-text);font-size:12px}
    .alert{background:var(--dd-danger-soft);color:var(--dd-danger-text);padding:10px 12px;border-radius:10px}.actions{display:flex;justify-content:flex-end;gap:10px;margin-top:12px}
    @media (max-width:560px){.two{grid-template-columns:1fr}dl{grid-template-columns:repeat(3,1fr)}}
  `],
})
export class TicketTypesComponent implements OnInit {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  currency = input('USD');

  eventId = input.required<number>();
  /** IANA zone of the event; sales windows are entered and shown in it. */
  timezone = input('UTC');
  changed = output<void>();

  items = signal<TicketType[]>([]);
  loading = signal(true); error = signal('');
  formOpen = signal(false); editing = signal<TicketType | null>(null); saving = signal(false); formError = signal(''); tried = signal(false);
  busy = signal<number | null>(null);

  form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    description: [''],
    price: this.fb.control<number | null>(0, [Validators.required, Validators.min(0)]),
    totalQuantity: this.fb.control<number | null>(100, [Validators.required, Validators.min(1)]),
    maxPerBooking: this.fb.control<number | null>(10, [Validators.required, Validators.min(1)]),
    salesStartAt: [''], salesEndAt: [''], active: [true],
  }, { validators: salesRange });

  ngOnInit() { this.load(); }
  pct(t: TicketType) { return t.totalQuantity ? Math.min(100, (t.sold / t.totalQuantity) * 100) : 0; }
  pctR(t: TicketType) { return t.totalQuantity ? Math.min(100 - this.pct(t), (t.reserved / t.totalQuantity) * 100) : 0; }
  bad(n: string) { const c = this.form.get(n); return !!c && c.invalid && (c.touched || this.tried()); }

  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<TicketType[]>(`/events/${this.eventId()}/ticket-types`).subscribe({
      next: l => { this.items.set(l); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e, 'Could not load ticket types.')); this.loading.set(false); },
    });
  }

  openForm(t?: TicketType) {
    this.editing.set(t ?? null); this.formError.set(''); this.tried.set(false);
    this.form.reset(t
      ? { name: t.name, description: t.description ?? '', price: t.price, totalQuantity: t.totalQuantity, maxPerBooking: t.maxPerBooking,
          salesStartAt: toZonedInput(t.salesStartAt, this.timezone()), salesEndAt: toZonedInput(t.salesEndAt, this.timezone()), active: t.active }
      : { name: '', description: '', price: 0, totalQuantity: 100, maxPerBooking: 10, salesStartAt: '', salesEndAt: '', active: true });
    this.formOpen.set(true);
  }

  save() {
    this.tried.set(true); this.formError.set('');
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const body: TicketTypeRequest = {
      name: v.name!.trim(), description: v.description || undefined, price: Number(v.price), totalQuantity: Number(v.totalQuantity),
      maxPerBooking: Number(v.maxPerBooking), salesStartAt: fromZonedInput(v.salesStartAt, this.timezone()), salesEndAt: fromZonedInput(v.salesEndAt, this.timezone()), active: !!v.active,
    };
    const t = this.editing();
    this.saving.set(true);
    const req = t ? this.api.put<TicketType>(`/ticket-types/${t.id}`, body) : this.api.post<TicketType>(`/events/${this.eventId()}/ticket-types`, body);
    req.subscribe({
      next: () => { this.saving.set(false); this.formOpen.set(false); this.toast.success(t ? 'Ticket type updated' : 'Ticket type added'); this.load(); this.changed.emit(); },
      error: e => {
        this.saving.set(false); this.formError.set(errorMessage(e, 'Could not save the ticket type.'));
        const errs = e instanceof HttpErrorResponse ? e.error?.errors : null;
        if (errs) for (const k of Object.keys(errs)) this.form.get(k)?.markAsTouched();
      },
    });
  }

  toggle(t: TicketType, active: boolean) {
    this.busy.set(t.id);
    this.api.patch<TicketType>(`/ticket-types/${t.id}/active`, { active }).subscribe({
      next: u => { this.items.update(l => l.map(x => x.id === u.id ? u : x)); this.busy.set(null); this.toast.success(active ? 'Ticket type activated' : 'Ticket type deactivated'); this.changed.emit(); },
      error: e => { this.busy.set(null); this.toast.error(errorMessage(e)); this.load(); },
    });
  }

  async remove(t: TicketType) {
    const ok = await this.confirm.ask({ title: 'Delete ticket type?', message: `"${t.name}" will be deleted. Ticket types that already have sales cannot be deleted; deactivate them instead.`, confirmText: 'Delete', danger: true });
    if (!ok) return;
    this.api.delete(`/ticket-types/${t.id}`).subscribe({
      next: () => { this.toast.success('Ticket type deleted'); this.load(); this.changed.emit(); },
      error: e => this.toast.error(errorMessage(e)),
    });
  }
}
