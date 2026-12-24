import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CurrencyOverview, ExchangeRate } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { EmptyStateComponent, LoadingComponent } from '../../shared/components/ui';

@Component({
  selector: 'dd-currencies',
  imports: [FormsModule, DatePipe, EmptyStateComponent, LoadingComponent],
  template: `
  <p class="intro">Reports and dashboards are shown in the base currency, <strong>{{ base() }}</strong>. An event can sell in any currency listed here;
    each booking freezes the rate in force when it is made, so changing a rate never rewrites past sales.</p>
  @if (error()) {<div class="err-box">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  <form class="card add" (ngSubmit)="save()" aria-label="Add or update an exchange rate">
    <div class="fld"><label for="cx-code">Currency code</label><input id="cx-code" class="inp" name="code" [(ngModel)]="code" maxlength="3" placeholder="USD" required style="text-transform:uppercase"/></div>
    <div class="fld"><label for="cx-rate">1 unit equals ({{ base() }})</label><input id="cx-rate" class="inp" name="rate" type="number" min="0" step="any" [(ngModel)]="rate" required/></div>
    <button class="btn" type="submit" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Save rate' }}</button>
  </form>
  <div class="card flush">
    @if (loading()) {<dd-loading/>}
    @else if (!rates().length) {<dd-empty icon="financials" title="No other currencies yet" text="Add a rate above to let organizers sell in another currency."/>}
    @else {
      <div class="tbl-wrap"><table class="tbl"><caption class="sr">Exchange rates to {{ base() }}</caption><thead><tr><th>Currency</th><th class="num">Rate to {{ base() }}</th><th>Updated</th><th class="num">Actions</th></tr></thead><tbody>
        @for (r of rates(); track r.currency) {<tr><td><strong>{{ r.currency }}</strong></td><td class="num">{{ r.rateToBase }}</td><td>{{ r.updatedAt | date:'MMM d, y, h:mm a' }}</td>
          <td class="num"><button class="btn plain" (click)="edit(r)">Edit</button> <button class="btn danger" (click)="remove(r)" [attr.aria-label]="'Remove ' + r.currency">Remove</button></td></tr>}
      </tbody></table></div>
    }
  </div>`,
  styles: [PAGE_CSS, `.intro{max-width:70ch;color:var(--dd-text-muted);margin:0 0 16px}.add{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap;margin-bottom:16px}
    .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}`],
})
export class CurrenciesComponent {
  private api = inject(ApiService); private toast = inject(ToastService); private confirm = inject(ConfirmService);
  base = signal(''); rates = signal<ExchangeRate[]>([]); loading = signal(true); error = signal(''); busy = signal(false);
  code = ''; rate: number | null = null;
  constructor() { this.load(); }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<CurrencyOverview>('/currencies').subscribe({
      next: o => { this.base.set(o.base); this.rates.set(o.rates); this.loading.set(false); },
      error: e => { this.loading.set(false); this.error.set(errorMessage(e)); },
    });
  }
  edit(r: ExchangeRate) { this.code = r.currency; this.rate = r.rateToBase; document.getElementById('cx-rate')?.focus(); }
  save() {
    const c = this.code.trim().toUpperCase();
    if (c.length !== 3 || !this.rate || this.rate <= 0) { this.toast.error('Enter a 3-letter currency code and a rate above zero.'); return; }
    this.busy.set(true);
    this.api.put<ExchangeRate>(`/currencies/${c}`, { rateToBase: this.rate }).subscribe({
      next: () => { this.busy.set(false); this.toast.success(`${c} rate saved.`); this.code = ''; this.rate = null; this.load(); },
      error: e => { this.busy.set(false); this.toast.error(errorMessage(e)); },
    });
  }
  async remove(r: ExchangeRate) {
    const ok = await this.confirm.ask({ title: `Remove ${r.currency}?`, message: 'Existing bookings keep their frozen rate. New events can no longer pick this currency.', confirmText: 'Remove', danger: true });
    if (!ok) return;
    this.api.delete(`/currencies/${r.currency}`).subscribe({ next: () => { this.toast.success('Rate removed.'); this.load(); }, error: e => this.toast.error(errorMessage(e)) });
  }
}
