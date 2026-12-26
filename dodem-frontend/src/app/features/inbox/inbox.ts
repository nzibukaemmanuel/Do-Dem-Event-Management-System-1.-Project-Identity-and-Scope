import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { AuthService } from '../../core/authentication/auth.service';
import { ACCESS } from '../../core/models/roles';
import { Message, PageDto } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { EmptyStateComponent, LoadingComponent, PaginationComponent, SearchInputComponent } from '../../shared/components/ui';
import { PaymentsPanelComponent } from './payments-panel';

@Component({
  selector: 'dd-inbox',
  imports: [DatePipe, IconComponent, EmptyStateComponent, LoadingComponent, PaginationComponent, SearchInputComponent, PaymentsPanelComponent],
  template: `
  <div class="tabs" role="tablist">
    <button role="tab" [attr.aria-selected]="tab()==='messages'" [class.on]="tab()==='messages'" (click)="tab.set('messages')">Messages @if (unread() > 0) {<span class="cnt">{{ unread() }}</span>}</button>
    @if (seesPayments) {<button role="tab" [attr.aria-selected]="tab()==='payments'" [class.on]="tab()==='payments'" (click)="tab.set('payments')">Payments</button>}
  </div>
  @if (tab() === 'payments') { <dd-payments-panel/> } @else {
  <div class="toolbar">
    <dd-search-input placeholder="Search messages" (search)="q=$event; reload()"/>
    <label class="tog"><input type="checkbox" [checked]="unreadOnly()" (change)="unreadOnly.set($any($event.target).checked); reload()"/> Unread only</label>
  </div>
  @if (error()) {<div class="err-box">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  <div class="panes" [class.reading]="current()">
    <div class="card flush list">
      @if (loading()) {<dd-loading/>}
      @else if (!rows().length) {<dd-empty icon="inbox" title="No messages" text="You're all caught up."/>}
      @else {
        @for (m of rows(); track m.id) {
          <button class="item" [class.unread]="!m.read" [class.sel]="current()?.id===m.id" (click)="open(m)">
            <span class="dot" [class.on]="!m.read"></span>
            <span class="txt"><span class="s">{{ m.subject }}</span><span class="sub">{{ m.sender }} · {{ m.createdAt | date:'MMM d, h:mm a' }}</span></span>
          </button>}
        <dd-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="page.set($event); load()"/>
      }
    </div>
    <div class="card read">
      @if (current(); as m) {
        <button class="btn plain back" (click)="current.set(null)"><dd-icon name="chevronLeft" [size]="16"/>Back</button>
        <h3>{{ m.subject }}</h3>
        <div class="sub">From {{ m.sender }} · {{ m.createdAt | date:'medium' }}</div>
        <div class="body">{{ m.body }}</div>
        <div class="row acts"><button class="btn ghost" (click)="toggleRead(m)">Mark as {{ m.read ? 'unread' : 'read' }}</button>
          <button class="btn danger" (click)="remove(m)"><dd-icon name="trash" [size]="16"/>Delete</button></div>
      } @else if (opening()) { <dd-loading/> }
      @else { <dd-empty icon="mail" title="Select a message" text="Choose a message from the list to read it."/> }
    </div>
  </div>}`,
  styles: [PAGE_CSS, `.tabs{display:flex;gap:8px;margin-bottom:16px}.tabs button{border:0;background:var(--dd-surface);border-radius:999px;padding:0 20px;min-height:40px;font-weight:600;color:var(--dd-text-muted);box-shadow:var(--dd-shadow)}
    .tabs button.on{background:var(--dd-primary-strong);color:#fff}.cnt{background:var(--dd-navy);color:#fff;border-radius:999px;padding:1px 8px;font-size:11px;margin-left:6px}
    .tog{display:flex;align-items:center;gap:8px;min-height:40px;font-weight:500}.tog input{width:18px;height:18px}
    .panes{display:grid;grid-template-columns:minmax(280px,380px) 1fr;gap:16px;align-items:start}
    .item{display:flex;gap:12px;width:100%;text-align:left;border:0;border-bottom:1px solid var(--dd-border);background:var(--dd-surface);padding:14px 16px;min-height:56px;align-items:center}
    .item:hover,.item.sel{background:var(--dd-tint)}.item.unread .s{font-weight:700}.dot{width:9px;height:9px;border-radius:50%;flex:none}.dot.on{background:var(--dd-primary)}
    .txt{display:flex;flex-direction:column;min-width:0}.s{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .read{min-height:300px}.read h3{font-size:18px;margin:8px 0 4px}.body{white-space:pre-wrap;margin:18px 0;line-height:1.6;overflow-wrap:anywhere}.back{display:none;margin-bottom:8px}
    @media (max-width:820px){.panes{grid-template-columns:1fr}.panes.reading .list{display:none}.panes:not(.reading) .read{display:none}.back{display:inline-flex}}`],
})
export class InboxComponent {
  seesPayments = inject(AuthService).hasRole(...ACCESS.money);
  private api = inject(ApiService); private toast = inject(ToastService); private confirm = inject(ConfirmService);
  tab = signal<'messages' | 'payments'>('messages');
  q = ''; unreadOnly = signal(false);
  rows = signal<Message[]>([]); page = signal(0); totalPages = signal(0); loading = signal(true); error = signal('');
  current = signal<Message | null>(null); opening = signal(false); unread = signal(0);

  constructor() { this.load(); }
  reload() { this.page.set(0); this.load(); }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<PageDto<Message>>('/inbox', { q: this.q, unread: this.unreadOnly(), page: this.page(), size: 15 }).subscribe({
      next: p => { this.rows.set(p.content); this.totalPages.set(p.totalPages); this.loading.set(false); },
      error: e => { this.loading.set(false); this.error.set(errorMessage(e)); this.toast.error(errorMessage(e)); },
    });
    this.refreshCount();
  }
  private refreshCount() { this.api.get<{ count: number }>('/inbox/unread-count').subscribe({ next: r => this.unread.set(r.count), error: () => undefined }); }
  private patch(m: Message) { this.rows.update(l => l.map(x => x.id === m.id ? m : x)); if (this.current()?.id === m.id) this.current.set(m); }

  open(m: Message) {
    this.current.set(m); this.opening.set(true);
    this.api.get<Message>('/inbox/' + m.id).subscribe({
      next: full => { this.opening.set(false); this.patch(full); this.refreshCount(); },
      error: e => { this.opening.set(false); this.current.set(null); this.toast.error(errorMessage(e)); },
    });
  }
  toggleRead(m: Message) {
    this.api.post<Message>(`/inbox/${m.id}/${m.read ? 'unread' : 'read'}`).subscribe({
      next: u => { this.patch(u); this.refreshCount(); this.toast.success(u.read ? 'Marked as read.' : 'Marked as unread.'); },
      error: e => this.toast.error(errorMessage(e)),
    });
  }
  async remove(m: Message) {
    if (!await this.confirm.ask({ title: 'Delete message?', message: 'This message will be permanently deleted.', confirmText: 'Delete', danger: true })) return;
    this.api.delete('/inbox/' + m.id).subscribe({
      next: () => { this.current.set(null); this.toast.success('Message deleted.'); this.load(); },
      error: e => this.toast.error(errorMessage(e)),
    });
  }
}
