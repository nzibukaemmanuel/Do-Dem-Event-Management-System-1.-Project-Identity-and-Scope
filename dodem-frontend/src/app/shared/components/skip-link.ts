import { Component } from '@angular/core';

/** First focusable element on every page: lets keyboard and screen-reader users jump past the navigation. */
@Component({
  selector: 'dd-skip-link',
  template: `<a class="skip" href="#main" (click)="go($event)">Skip to main content</a>`,
  styles: [`.skip{position:absolute;left:8px;top:-60px;z-index:3000;background:var(--dd-navy);color:#fff;padding:10px 16px;border-radius:10px;font-weight:600;text-decoration:none;transition:top .1s}
    .skip:focus{top:8px;outline:3px solid var(--dd-primary-strong);outline-offset:2px}`],
})
export class SkipLinkComponent {
  go(e: Event) {
    e.preventDefault();   // a hash link would change the router URL
    document.getElementById('main')?.focus();   // focusing scrolls it into view
  }
}
