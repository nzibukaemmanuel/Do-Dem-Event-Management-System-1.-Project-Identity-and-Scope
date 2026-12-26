import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Client, CreatedClient, CurrencyOverview } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { EmptyStateComponent, LoadingComponent, ModalComponent, SearchInputComponent } from '../../shared/components/ui';
import { MoneyPipe } from '../../shared/pipes/money.pipe';

@Component({
  selector: 'dd-clients',
  imports: [RouterLink, ReactiveFormsModule, EmptyStateComponent, LoadingComponent, ModalComponent, SearchInputComponent, MoneyPipe],
  template: `
  <p class="intro">Clients are the organisations that own events on Do-Dem. Add a client to create their organizer account; they sign in with the temporary password and run their own events.
    Revenue is shown in <strong>{{ base() }}</strong> and counts confirmed, paid bookings only.</p>
  <div class="toolbar"><dd-search-input placeholder="Search client, contact or email" (search)="q.set($event.toLowerCase())"/>
    <button class="btn" (click)="openNew()">Add client</button></div>
  @if (error()) {<div class="err-box">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  <div class="card flush">
    @if (loading()) {<dd-loading/>}
    @else if (!filtered().length) {<dd-empty icon="users" title="No clients yet" text="Add your first client to onboard an event owner."/>}
    @else {
      <div class="tbl-wrap collapse"><table class="tbl"><caption class="sr">Clients</caption>
        <thead><tr><th>Client</th><th>Contact</th><th>Email</th><th class="num">Events</th><th class="num">Tickets sold</th><th class="num">Revenue</th><th>Status</th><th class="num">Actions</th></tr></thead>
        <tbody>@for (c of filtered(); track c.userId) {<tr>
          <td><a [routerLink]="['/app/admin/clients', c.userId]"><strong>{{ c.companyName }}</strong></a><div class="sub">{{ c.country || '—' }}@if (c.website) { · {{ c.website }}}</div></td>
          <td>{{ c.contactName }}@if (c.phone) {<div class="sub">{{ c.phone }}</div>}</td>
          <td>{{ c.email }}</td>
          <td class="num">{{ c.events }}<div class="sub">{{ c.upcomingEvents }} upcoming</div></td>
          <td class="num">{{ c.ticketsSold }}</td>
          <td class="num">{{ c.revenue | money: base() }}</td>
          <td><span class="st" [class.off]="!c.enabled">{{ c.enabled ? 'Active' : 'Disabled' }}</span></td>
          <td class="num"><button class="btn ghost" (click)="openEdit(c)" [attr.aria-label]="'Edit ' + c.companyName">Edit</button>
            <button class="btn plain" (click)="toggle(c)">{{ c.enabled ? 'Disable' : 'Enable' }}</button></td></tr>}</tbody></table></div>
      <div class="mcards">@for (c of filtered(); track c.userId) {<div class="mcard"><div class="top"><div><a [routerLink]="['/app/admin/clients', c.userId]"><strong>{{ c.companyName }}</strong></a><div class="sub">{{ c.contactName }} · {{ c.email }}</div></div>
          <span class="st" [class.off]="!c.enabled">{{ c.enabled ? 'Active' : 'Disabled' }}</span></div>
        <div class="sub">{{ c.events }} events · {{ c.ticketsSold }} tickets · {{ c.revenue | money: base() }}</div>
        <div class="row"><button class="btn ghost" (click)="openEdit(c)">Edit</button><button class="btn plain" (click)="toggle(c)">{{ c.enabled ? 'Disable' : 'Enable' }}</button></div></div>}</div>
    }
  </div>

  <dd-modal [open]="formOpen()" [title]="editing() ? 'Edit client' : 'Add client'" [width]="560" (closed)="formOpen.set(false)">
    <form [formGroup]="f" (ngSubmit)="save()" class="form" novalidate>
      <div class="fld"><label for="cl-co">Company / organisation *</label><input id="cl-co" class="inp" maxlength="200" formControlName="companyName" [class.bad]="bad('companyName')"/>
        @if (bad('companyName')) {<span class="err">The company name is required.</span>}</div>
      <div class="two">
        <div class="fld"><label for="cl-ct">Contact person *</label><input id="cl-ct" class="inp" maxlength="150" formControlName="contactName" [class.bad]="bad('contactName')"/>
          @if (bad('contactName')) {<span class="err">The contact name is required.</span>}</div>
        <div class="fld"><label for="cl-ph">Phone</label><input id="cl-ph" class="inp" type="tel" maxlength="30" formControlName="phone"/></div>
      </div>
      <div class="fld"><label for="cl-em">Sign-in email *</label><input id="cl-em" class="inp" type="email" formControlName="email" [class.bad]="bad('email')"/>
        @if (bad('email')) {<span class="err">Enter a valid email address.</span>}
        @if (editing()) {<span class="hint">The email is the client's login and cannot be changed here.</span>}</div>
      <div class="two">
        <div class="fld"><label for="cl-co2">Country</label><input id="cl-co2" class="inp" maxlength="80" formControlName="country"/></div>
        <div class="fld"><label for="cl-wb">Website</label><input id="cl-wb" class="inp" maxlength="255" formControlName="website" placeholder="https://"/></div>
      </div>
      <div class="fld"><label for="cl-ad">Address</label><input id="cl-ad" class="inp" maxlength="255" formControlName="address"/></div>
      <div class="fld"><label for="cl-nt">Internal notes</label><textarea id="cl-nt" class="inp" rows="3" maxlength="2000" formControlName="notes"></textarea></div>
      <div class="row end"><button type="button" class="btn plain" (click)="formOpen.set(false)">Cancel</button>
        <button class="btn" [disabled]="busy()">{{ busy() ? 'Saving…' : editing() ? 'Save changes' : 'Create client' }}</button></div>
    </form>
  </dd-modal>

  <dd-modal [open]="!!created()" title="Client created" [width]="480" (closed)="created.set(null)">
    @if (created(); as c) {
      <p>The organizer account for <strong>{{ c.client.companyName }}</strong> is ready. Share these sign-in details with the client. The password is shown only now.</p>
      <dl class="cred"><dt>Email</dt><dd>{{ c.client.email }}</dd><dt>Temporary password</dt><dd><code>{{ c.temporaryPassword }}</code></dd></dl>
      <div class="row end"><button class="btn ghost" (click)="copy(c)">Copy details</button><button class="btn" (click)="created.set(null)">Done</button></div>
    }
  </dd-modal>`,
  styles: [PAGE_CSS, `.intro{margin:0 0 14px;color:var(--dd-text-muted)}.form{display:flex;flex-direction:column;gap:14px}.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .end{justify-content:flex-end}.hint{font-size:12px;color:var(--dd-text-muted)}.st{font-size:12px;font-weight:600;color:var(--dd-success-text)}.st.off{color:var(--dd-danger-text)}
    .cred{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;background:var(--dd-bg);border-radius:12px;padding:14px;margin:12px 0 16px}.cred dt{font-weight:600}.cred dd{margin:0;word-break:break-all}
    .cred code{font-size:15px;font-weight:700;letter-spacing:.3px}textarea.inp{resize:vertical}@media(max-width:560px){.two{grid-template-columns:1fr}}`],
})
export class ClientsComponent {
  private api = inject(ApiService); private toast = inject(ToastService); private confirm = inject(ConfirmService); private fb = inject(FormBuilder);
  clients = signal<Client[]>([]); base = signal('USD'); q = signal(''); loading = signal(true); error = signal(''); busy = signal(false);
  formOpen = signal(false); editing = signal<Client | null>(null); created = signal<CreatedClient | null>(null);
  filtered = computed(() => {
    const q = this.q();
    return this.clients().filter(c => !q || [c.companyName, c.contactName, c.email].some(s => (s ?? '').toLowerCase().includes(q)));
  });
  f = this.fb.nonNullable.group({
    companyName: ['', [Validators.required, Validators.maxLength(200)]], contactName: ['', [Validators.required, Validators.maxLength(150)]],
    email: ['', [Validators.required, Validators.email]], phone: [''], country: [''], website: [''], address: [''], notes: [''],
  });
  constructor() { this.load(); }
  bad(n: 'companyName' | 'contactName' | 'email') { const c = this.f.controls[n]; return c.invalid && (c.touched || c.dirty); }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<CurrencyOverview>('/currencies').subscribe({ next: o => this.base.set(o.base) });
    this.api.get<Client[]>('/admin/clients').subscribe({
      next: l => { this.clients.set(l); this.loading.set(false); },
      error: e => { this.loading.set(false); this.error.set(errorMessage(e)); },
    });
  }
  openNew() {
    this.editing.set(null); this.f.reset({ companyName: '', contactName: '', email: '', phone: '', country: '', website: '', address: '', notes: '' });
    this.f.controls.email.enable(); this.formOpen.set(true);
  }
  openEdit(c: Client) {
    this.editing.set(c);
    this.f.reset({ companyName: c.companyName, contactName: c.contactName, email: c.email, phone: c.phone ?? '', country: c.country ?? '', website: c.website ?? '', address: c.address ?? '', notes: c.notes ?? '' });
    this.f.controls.email.disable(); this.formOpen.set(true);
  }
  save() {
    if (this.f.invalid) { this.f.markAllAsTouched(); return; }
    const v = this.f.getRawValue(), ed = this.editing();
    this.busy.set(true);
    if (ed) {
      const { email: _email, ...body } = v;
      this.api.put<Client>(`/admin/clients/${ed.userId}`, body).subscribe({
        next: c => { this.busy.set(false); this.formOpen.set(false); this.clients.update(l => l.map(x => x.userId === c.userId ? c : x)); this.toast.success('Client updated.'); },
        error: e => { this.busy.set(false); this.toast.error(errorMessage(e)); },
      });
    } else {
      this.api.post<CreatedClient>('/admin/clients', v).subscribe({
        next: r => { this.busy.set(false); this.formOpen.set(false); this.clients.update(l => [...l, r.client]); this.created.set(r); },
        error: e => { this.busy.set(false); this.toast.error(errorMessage(e)); },
      });
    }
  }
  async toggle(c: Client) {
    const enable = !c.enabled;
    const ok = await this.confirm.ask({ title: enable ? 'Enable client?' : 'Disable client?',
      message: enable ? `${c.companyName} will be able to sign in again.` : `${c.companyName} will no longer be able to sign in. Their events stay as they are.`, confirmText: enable ? 'Enable' : 'Disable' });
    if (!ok) return;
    this.api.put<Client>(`/admin/clients/${c.userId}/enabled`, { enabled: enable }).subscribe({
      next: () => { this.clients.update(l => l.map(x => x.userId === c.userId ? { ...x, enabled: enable } : x)); this.toast.success(enable ? 'Client enabled.' : 'Client disabled.'); },
      error: e => this.toast.error(errorMessage(e)),
    });
  }
  copy(c: CreatedClient) {
    navigator.clipboard?.writeText(`Do-Dem sign-in\nEmail: ${c.client.email}\nTemporary password: ${c.temporaryPassword}`)
      .then(() => this.toast.success('Details copied.'), () => this.toast.error('Could not copy. Select the text instead.'));
  }
}
