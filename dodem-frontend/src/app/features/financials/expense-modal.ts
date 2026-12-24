import { Component, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { ModalComponent } from '../../shared/components/ui';

@Component({
  selector: 'dd-expense-modal',
  imports: [ReactiveFormsModule, ModalComponent],
  template: `
  <dd-modal [open]="open()" title="Add expense" [width]="480" (closed)="closed.emit()">
    <form [formGroup]="f" (ngSubmit)="save()" class="form" novalidate>
      <div class="fld"><label for="xe">Event (optional)</label><select id="xe" formControlName="eventId">
        <option value="">General expense</option>@for (e of events(); track e.id) {<option [value]="e.id">{{ e.title }}</option>}</select></div>
      <div class="fld"><label for="xa">Amount</label><input id="xa" type="number" step="0.01" min="0.01" formControlName="amount" [class.bad]="bad('amount')"/>
        @if (bad('amount')) {<span class="err">Enter an amount of at least 0.01.</span>}</div>
      <div class="fld"><label for="xd">Description</label><input id="xd" maxlength="255" formControlName="description" [class.bad]="bad('description')"/>
        @if (bad('description')) {<span class="err">A description is required.</span>}</div>
      <div class="fld"><label for="xt">Date</label><input id="xt" type="date" formControlName="date"/></div>
      <div class="row end"><button type="button" class="btn plain" (click)="closed.emit()">Cancel</button><button class="btn" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Add expense' }}</button></div>
    </form>
  </dd-modal>`,
  styles: [PAGE_CSS, `.form{display:flex;flex-direction:column;gap:14px}.end{justify-content:flex-end}`],
})
export class ExpenseModalComponent {
  private api = inject(ApiService); private toast = inject(ToastService); private fb = inject(FormBuilder);
  open = input.required<boolean>(); events = input.required<{ id: number; title: string }[]>();
  closed = output<void>(); saved = output<void>(); busy = signal(false);
  f = this.fb.nonNullable.group({
    eventId: [''], amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    description: ['', [Validators.required, Validators.maxLength(255)]], date: [new Date().toISOString().slice(0, 10)],
  });
  bad(n: 'amount' | 'description') { const c = this.f.controls[n]; return c.invalid && (c.touched || c.dirty); }
  save() {
    if (this.f.invalid) { this.f.markAllAsTouched(); return; }
    const v = this.f.getRawValue();
    this.busy.set(true);
    this.api.post('/financials/expenses', { eventId: v.eventId ? Number(v.eventId) : null, amount: v.amount, description: v.description.trim(), date: v.date || null }).subscribe({
      next: () => { this.busy.set(false); this.toast.success('Expense added.'); this.f.reset({ eventId: '', amount: null, description: '', date: new Date().toISOString().slice(0, 10) }); this.saved.emit(); },
      error: e => { this.busy.set(false); this.toast.error(errorMessage(e)); },
    });
  }
}
