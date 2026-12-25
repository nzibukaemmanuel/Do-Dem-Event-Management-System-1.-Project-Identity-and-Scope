import { Injectable, effect, signal } from '@angular/core';

export type ThemeChoice = 'light' | 'dark';
const KEY = 'dd-theme';

/** Light/dark theme. Uses the saved choice, else the operating system's preference, and keeps following the OS until the user picks. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  readonly theme = signal<ThemeChoice>(this.initial());

  constructor() {
    effect(() => document.documentElement.setAttribute('data-theme', this.theme()));
    this.media?.addEventListener?.('change', e => { if (!this.saved()) this.theme.set(e.matches ? 'dark' : 'light'); });
  }

  toggle() { this.set(this.theme() === 'dark' ? 'light' : 'dark'); }

  set(t: ThemeChoice) {
    this.theme.set(t);
    try { localStorage.setItem(KEY, t); } catch { /* storage blocked: the choice lasts for this visit only */ }
  }

  private saved(): ThemeChoice | null {
    try { const v = localStorage.getItem(KEY); return v === 'dark' || v === 'light' ? v : null; } catch { return null; }
  }
  private initial(): ThemeChoice { return this.saved() ?? (this.media?.matches ? 'dark' : 'light'); }
}
