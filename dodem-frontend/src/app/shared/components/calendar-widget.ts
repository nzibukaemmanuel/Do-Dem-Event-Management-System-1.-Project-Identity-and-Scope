import { Component, OnInit, computed, input, output, signal } from '@angular/core';
import { IconComponent } from './icon';

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Compact month calendar: today in orange, a dot under days that have events, click to select a day. */
@Component({
  selector: 'dd-calendar-widget',
  imports: [IconComponent],
  template: `
  <div class="hd">
    <strong>{{ monthLabel() }}</strong>
    <span class="nav"><button type="button" (click)="shift(-1)" aria-label="Previous month"><dd-icon name="chevronLeft" [size]="16"/></button>
      <button type="button" (click)="shift(1)" aria-label="Next month"><dd-icon name="chevronRight" [size]="16"/></button></span>
  </div>
  <div class="grid" role="group" [attr.aria-label]="monthLabel()">
    @for (w of weekdays; track w) {<span class="wd" aria-hidden="true">{{ w }}</span>}
    @for (c of cells(); track c.key) {
      @if (c.day) {
        <button type="button" class="d" [class.today]="c.today" [class.sel]="c.selected" [class.has]="c.has"
          [attr.aria-label]="c.key + (c.has ? ', has events' : '')" [attr.aria-pressed]="c.selected" (click)="pick(c.date!)">{{ c.day }}</button>
      } @else {<span></span>}
    }
  </div>`,
  styles: [`
    :host{display:block}.hd{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.hd strong{font-size:15px}
    .nav{display:flex;gap:4px}.nav button{width:32px;height:32px;border-radius:50%;border:1px solid var(--dd-border);background:var(--dd-surface);display:grid;place-items:center;color:var(--dd-text)}
    .grid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center}.wd{font-size:11px;color:var(--dd-text-muted);padding:4px 0}
    .d{position:relative;aspect-ratio:1;max-height:40px;min-height:34px;width:100%;border:0;background:none;border-radius:50%;font-size:13px;color:var(--dd-text);padding:0}
    .d:hover{background:var(--dd-primary-soft)}.d.today{background:var(--dd-primary-strong);color:#fff;font-weight:700}
    .d.sel:not(.today){outline:2px solid var(--dd-primary);outline-offset:-2px}
    .d.has::after{content:'';position:absolute;left:50%;bottom:3px;width:5px;height:5px;margin-left:-2.5px;border-radius:50%;background:var(--dd-primary)}
    .d.today.has::after{background:var(--dd-surface)}
  `],
})
export class CalendarWidgetComponent implements OnInit {
  /** Day keys (YYYY-MM-DD, local) that have events. */
  eventDays = input<string[]>([]);
  selected = input<string | null>(null);
  /** Emits the first day of the newly visible month. */
  monthChange = output<Date>();
  dayClick = output<Date>();

  weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  private view = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  monthLabel = computed(() => this.view().toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));

  cells = computed(() => {
    const v = this.view(), has = new Set(this.eventDays()), today = dayKey(new Date()), sel = this.selected();
    const out: { key: string; day?: number; date?: Date; today?: boolean; selected?: boolean; has?: boolean }[] = [];
    for (let i = 0; i < v.getDay(); i++) out.push({ key: 'b' + i });
    const n = new Date(v.getFullYear(), v.getMonth() + 1, 0).getDate();
    for (let d = 1; d <= n; d++) {
      const date = new Date(v.getFullYear(), v.getMonth(), d), key = dayKey(date);
      out.push({ key, day: d, date, today: key === today, selected: key === sel, has: has.has(key) });
    }
    return out;
  });

  /** Range of the visible month: [first day, first day of next month). */
  range() { const v = this.view(); return { from: v, to: new Date(v.getFullYear(), v.getMonth() + 1, 1) }; }
  ngOnInit() { this.monthChange.emit(this.view()); }
  shift(delta: number) { const v = this.view(); const nv = new Date(v.getFullYear(), v.getMonth() + delta, 1); this.view.set(nv); this.monthChange.emit(nv); }
  pick(d: Date) { this.dayClick.emit(d); }
}
