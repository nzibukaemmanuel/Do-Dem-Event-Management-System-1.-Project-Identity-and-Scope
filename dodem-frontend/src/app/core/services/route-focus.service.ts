import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

/**
 * A single-page app never reloads, so a screen-reader user gets no cue that the page changed and keyboard focus is left
 * on a link that may no longer exist. After every in-app navigation, focus moves to the new page's heading (or <main>).
 */
@Injectable({ providedIn: 'root' })
export class RouteFocusService {
  private doc = inject(DOCUMENT);
  private first = true;

  constructor() {
    inject(Router).events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe(() => {
      if (this.first) { this.first = false; return; }          // the initial load keeps the browser's default focus
      setTimeout(() => this.focusHeading(), 150);              // let the routed component render its heading
    });
  }

  /** Returns the element that received focus, if any. */
  focusHeading(): HTMLElement | null {
    const target = this.doc.querySelector<HTMLElement>('main h1') ?? this.doc.querySelector<HTMLElement>('header h1, h1') ?? this.doc.getElementById('main');
    if (!target) return null;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.style.outline = 'none';
    target.focus();
    return target;
  }
}
