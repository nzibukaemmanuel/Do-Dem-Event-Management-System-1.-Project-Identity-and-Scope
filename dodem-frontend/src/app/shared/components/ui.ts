import { CurrencyPipe } from '@angular/common';
import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConfirmService } from '../../core/services/confirm.service';
import { ToastService } from '../../core/services/toast.service';
import { inject } from '@angular/core';
import { IconComponent } from './icon';
import { EventDto } from '../../core/models/api.models';
import { ZonedDatePipe } from '../pipes/zoned-date.pipe';

/** Colored pill for any status value (booking, payment, event lifecycle, ticket...). */
@Component({
  selector: 'dd-badge',
  template: `<span class="b" [class]="tone()">{{ label() }}</span>`,
  styles: [`.b{display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap}
    .success{background:var(--dd-success-soft);color:#1d7449}.warning{background:var(--dd-warning-soft);color:#7d5509}.danger{background:var(--dd-danger-soft);color:#b32d2d}
    .info{background:var(--dd-primary-soft);color:#a94709}.muted{background:var(--dd-track);color:#6b6b73}.navy{background:#17182d;color:#fff}`],
})
export class BadgeComponent {
  value = input.required<string | null | undefined>();
  label = computed(() => (this.value() ?? '').replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase()));
  tone = computed(() => {
    switch (this.value()) {
      case 'CONFIRMED': case 'SUCCESSFUL': case 'PUBLISHED': case 'VALID': case 'ONGOING': case 'CHECKED_IN': case 'ACTIVE': return 'success';
      case 'PENDING': case 'PARTIALLY_REFUNDED': case 'DRAFT': return 'warning';
      case 'CANCELLED': case 'FAILED': case 'EXPIRED': return 'danger';
      case 'UPCOMING': return 'info';
      case 'REFUNDED': case 'COMPLETED': return 'muted';
      default: return 'muted';
    }
  });
}

@Component({
  selector: 'dd-stat-card',
  imports: [IconComponent],
  template: `<div class="card"><span class="ic"><dd-icon [name]="icon()" [size]="22"/></span>
    <div><div class="l">{{ label() }}</div><div class="v">{{ value() }}</div></div></div>`,
  styles: [`.card{display:flex;align-items:center;gap:14px;background:var(--dd-surface);border-radius:16px;padding:18px 20px;box-shadow:var(--dd-shadow)}
    .ic{width:46px;height:46px;border-radius:50%;background:var(--dd-primary-strong);color:#fff;display:grid;place-items:center}
    .l{color:var(--dd-text-muted);font-size:12px}.v{font-size:24px;font-weight:700}`],
})
export class StatCardComponent {
  icon = input.required<string>(); label = input.required<string>(); value = input.required<string | number>();
}

@Component({
  selector: 'dd-pagination',
  imports: [IconComponent],
  template: `@if (totalPages() > 1) {<nav class="pg"><button (click)="go(page()-1)" [disabled]="page()===0" aria-label="Previous"><dd-icon name="chevronLeft" [size]="16"/></button>
    <span>Page {{ page()+1 }} of {{ totalPages() }}</span>
    <button (click)="go(page()+1)" [disabled]="page()+1>=totalPages()" aria-label="Next"><dd-icon name="chevronRight" [size]="16"/></button></nav>}`,
  styles: [`.pg{display:flex;align-items:center;gap:12px;justify-content:center;padding:14px 0;color:var(--dd-text-muted)}
    button{border:1px solid var(--dd-border);background:var(--dd-surface);border-radius:50%;width:34px;height:34px;display:grid;place-items:center}
    button:disabled{opacity:.4;cursor:default}`],
})
export class PaginationComponent {
  page = input.required<number>(); totalPages = input.required<number>(); pageChange = output<number>();
  go(p: number) { if (p >= 0 && p < this.totalPages()) this.pageChange.emit(p); }
}

@Component({
  selector: 'dd-empty',
  imports: [IconComponent],
  template: `<div class="e"><dd-icon [name]="icon()" [size]="34"/><strong>{{ title() }}</strong><span>{{ text() }}</span><ng-content/></div>`,
  styles: [`.e{display:flex;flex-direction:column;align-items:center;gap:8px;padding:40px 16px;color:var(--dd-text-muted);text-align:center}
    strong{color:var(--dd-text)}`],
})
export class EmptyStateComponent { icon = input('events'); title = input('Nothing here yet'); text = input(''); }

@Component({
  selector: 'dd-loading',
  template: `<div class="w" role="status" aria-label="Loading"><span class="s"></span></div>`,
  styles: [`.w{display:grid;place-items:center;padding:36px}.s{width:30px;height:30px;border:3px solid var(--dd-primary-soft);border-top-color:var(--dd-primary);
    border-radius:50%;animation:r .8s linear infinite}@keyframes r{to{transform:rotate(360deg)}}`],
})
export class LoadingComponent {}

@Component({
  selector: 'dd-search-input',
  imports: [IconComponent],
  template: `<label class="s"><dd-icon name="search" [size]="16"/><input type="search" [placeholder]="placeholder()" [value]="value()" (input)="onInput($any($event.target).value)"/></label>`,
  styles: [`.s{display:flex;align-items:center;gap:8px;background:var(--dd-surface);border:1px solid var(--dd-border);border-radius:999px;padding:0 14px;height:40px;color:var(--dd-text-muted);min-width:0}
    input{border:0;outline:0;background:transparent;flex:1;min-width:0;font:inherit;color:var(--dd-text)}`],
})
export class SearchInputComponent {
  placeholder = input('Search'); value = input(''); search = output<string>();
  private t?: ReturnType<typeof setTimeout>;
  onInput(v: string) { clearTimeout(this.t); this.t = setTimeout(() => this.search.emit(v), 300); }
}

@Component({
  selector: 'dd-modal',
  imports: [IconComponent],
  template: `@if (open()) {<div class="bg" (click)="closed.emit()"><div class="m" [style.max-width.px]="width()" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
    <header><h3>{{ title() }}</h3><button class="x" (click)="closed.emit()" aria-label="Close"><dd-icon name="close" [size]="18"/></button></header>
    <div class="body"><ng-content/></div></div></div>}`,
  styles: [`.bg{position:fixed;inset:0;background:rgba(23,24,45,.45);display:grid;place-items:center;z-index:1000;padding:16px;overflow:auto}
    .m{background:var(--dd-surface);border-radius:16px;width:100%;max-height:92vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.25)}
    header{display:flex;justify-content:space-between;align-items:center;padding:18px 22px;border-bottom:1px solid var(--dd-border)}
    .x{background:none;border:0;color:var(--dd-text-muted)}.body{padding:22px}`],
})
export class ModalComponent { open = input.required<boolean>(); title = input(''); width = input(560); closed = output<void>(); }

/** Mounted once in the root component: renders toasts and the confirm dialog. */
@Component({
  selector: 'dd-overlays',
  imports: [IconComponent],
  template: `
    <div class="toasts">@for (t of toast.toasts(); track t.id) {
      <div class="t" [class]="t.kind" [attr.role]="t.kind === 'error' ? 'alert' : 'status'">
        <dd-icon [name]="t.kind==='success'?'check':t.kind==='error'?'alert':'bell'" [size]="18"/><span class="tx">{{ t.text }}</span>
        <button type="button" class="x" aria-label="Dismiss notification" (click)="toast.dismiss(t.id)">×</button></div>}</div>
    @if (confirm.current(); as c) {<div class="bg"><div class="c" role="alertdialog" aria-modal="true" aria-labelledby="dd-confirm-title" aria-describedby="dd-confirm-msg" (keydown)="onDialogKey($event)">
      <h3 id="dd-confirm-title">{{ c.title }}</h3><p id="dd-confirm-msg">{{ c.message }}</p>
      <div class="a"><button class="n" (click)="confirm.answer(false)">Cancel</button>
      <button class="y" [class.danger]="c.danger" (click)="confirm.answer(true)">{{ c.confirmText || 'Confirm' }}</button></div></div></div>}`,
  styles: [`.toasts{position:fixed;right:16px;bottom:16px;display:flex;flex-direction:column;gap:8px;z-index:2000;max-width:min(380px,calc(100vw - 32px))}
    .t{display:flex;gap:10px;align-items:center;padding:12px 16px;border-radius:12px;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.2);font-weight:500}.tx{flex:1;min-width:0;overflow-wrap:anywhere}
    .x{background:transparent;color:#fff;border:0;font-size:20px;line-height:1;padding:0 4px;min-height:auto;cursor:pointer;border-radius:6px}.x:focus-visible{outline:2px solid #fff;outline-offset:2px}
    .success{background:var(--dd-success-text)}.error{background:var(--dd-danger-text)}.info{background:var(--dd-navy)}
    .bg{position:fixed;inset:0;background:rgba(23,24,45,.45);display:grid;place-items:center;z-index:1500;padding:16px}
    .c{background:var(--dd-surface);border-radius:16px;padding:24px;max-width:420px;width:100%}p{color:var(--dd-text-muted)}
    .a{display:flex;justify-content:flex-end;gap:10px;margin-top:20px}button{border:0;border-radius:999px;padding:10px 20px;font-weight:600;min-height:40px}
    .n{background:var(--dd-track)}.y{background:var(--dd-primary-strong);color:#fff}.y.danger{background:var(--dd-danger-text)}`],
})
export class OverlaysComponent {
  toast = inject(ToastService); confirm = inject(ConfirmService);
  private opener: HTMLElement | null = null;

  constructor() {
    // keyboard users: focus moves into the dialog (on the safe choice) and returns to where it was when the dialog closes
    effect(() => {
      const open = this.confirm.current() !== null;
      untracked(() => {
        if (open) {
          this.opener = document.activeElement as HTMLElement | null;
          setTimeout(() => document.querySelector<HTMLElement>('.c .n')?.focus());
        } else if (this.opener) { this.opener.focus?.(); this.opener = null; }
      });
    });
  }

  /** Escape cancels; Tab stays inside the dialog while it is open. */
  onDialogKey(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); this.confirm.answer(false); return; }
    if (e.key !== 'Tab') return;
    const buttons = Array.from((e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button'));
    if (!buttons.length) return;
    const first = buttons[0], last = buttons[buttons.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}

/** Event card used by the dashboard "All Events" grid and the public discovery page. */
@Component({
  selector: 'dd-event-card',
  imports: [RouterLink, ZonedDatePipe, CurrencyPipe, IconComponent],
  template: `<a class="c" [routerLink]="link()">
    <div class="img" [style.background-image]="event().bannerUrl ? 'url(' + event().bannerUrl + ')' : 'none'"><span class="cat">{{ event().categoryName }}</span>
      @if (event().lifecycle==='CANCELLED') {<span class="cx">Cancelled</span>}</div>
    <div class="b"><h4>{{ event().title }}</h4>
      <p class="m"><dd-icon name="pin" [size]="14"/>{{ event().location || 'Location to be announced' }}</p>
      <p class="m"><dd-icon name="calendar" [size]="14"/>{{ event().startAt | zdate:'MMM d, y · h:mm a':event().timezone }}</p>
      @if (showPrice() && event().minPrice != null) {<p class="p">From {{ event().minPrice === 0 ? 'Free' : (event().minPrice! | currency:(event().currency || currency()):'symbol':'1.0-2') }}</p>}
    </div></a>`,
  styles: [`.c{display:block;background:var(--dd-surface);border-radius:16px;overflow:hidden;box-shadow:var(--dd-shadow);transition:transform .15s,box-shadow .15s}
    .c:hover{transform:translateY(-2px);box-shadow:0 8px 24px rgba(23,24,45,.1)}
    .img{height:150px;background:linear-gradient(135deg,#f47b32,#17182d) center/cover;position:relative}
    .cat{position:absolute;left:10px;top:10px;background:var(--dd-surface);border-radius:8px;padding:3px 10px;font-size:12px;font-weight:600}
    .cx{position:absolute;right:10px;top:10px;background:var(--dd-danger-text);color:#fff;border-radius:8px;padding:3px 10px;font-size:12px;font-weight:600}
    .b{padding:14px 16px 16px}h4{font-size:15px;margin-bottom:6px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .m{display:flex;gap:6px;align-items:center;color:var(--dd-text-muted);font-size:12.5px;margin:3px 0}.p{margin-top:8px;font-weight:700;color:var(--dd-primary-text)}`],
})
export class EventCardComponent {
  event = input.required<EventDto>(); link = input.required<string | unknown[]>(); showPrice = input(false); currency = input('USD');
}

/** QR image for a ticket code (generated by the backend). */
@Component({
  selector: 'dd-qr',
  template: `<img [src]="'/api/public/tickets/' + code() + '/qr.png'" [width]="size()" [height]="size()" alt="Ticket QR code" />`,
  styles: [':host{display:inline-block;background:var(--dd-surface);padding:8px;border-radius:12px}img{display:block}'],
})
export class QrComponent { code = input.required<string>(); size = input(180); }
