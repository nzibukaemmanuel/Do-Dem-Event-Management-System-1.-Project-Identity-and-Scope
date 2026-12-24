import { Directive, ElementRef, HostListener, inject } from '@angular/core';

/** Hides a broken <img> so the card's gradient background shows instead. */
@Directive({ selector: 'img[ddFallback]' })
export class ImgFallbackDirective {
  private el = inject<ElementRef<HTMLImageElement>>(ElementRef);
  @HostListener('error') onError() { this.el.nativeElement.style.visibility = 'hidden'; }
}
