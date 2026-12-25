import { Component, computed, input } from '@angular/core';

/** Read-only star rating (supports fractional averages). */
@Component({
  selector: 'dd-stars',
  template: `<span class="s" [attr.aria-label]="value().toFixed(1) + ' out of 5 stars'" role="img"><span class="bg">★★★★★</span><span class="fg" [style.width.%]="pct()">★★★★★</span></span>`,
  styles: [`.s{position:relative;display:inline-block;font-size:var(--sz,16px);letter-spacing:2px;line-height:1}.bg{color:var(--dd-track)}
    .fg{position:absolute;left:0;top:0;overflow:hidden;white-space:nowrap;color:#f2b84b}`],
})
export class StarsComponent {
  value = input.required<number>();
  pct = computed(() => Math.max(0, Math.min(5, this.value())) / 5 * 100);
}
