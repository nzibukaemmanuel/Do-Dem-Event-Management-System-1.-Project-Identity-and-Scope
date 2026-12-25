import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/authentication/auth.service';
import { SkipLinkComponent } from '../../shared/components/skip-link';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle';
import { LogoComponent } from '../logo';

/** Chrome for everything customer-facing: discovery, event pages, checkout, sign-in and the attendee account. */
@Component({
  selector: 'dd-public-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LogoComponent, SkipLinkComponent, ThemeToggleComponent],
  template: `
  <dd-skip-link />
  <header class="top"><div class="wrap">
    <a routerLink="/" class="brand"><dd-logo /></a>
    <nav aria-label="Primary">
      <a routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{exact:true}">Discover events</a>
      @if (auth.isLoggedIn()) {
        @if (auth.isStaffSide() || auth.role()==='STAFF') {<a [routerLink]="auth.homeFor(auth.role())" class="pill">Open workspace</a>}
        @else {<a routerLink="/account" routerLinkActive="on">My tickets</a>}
        <button class="link" (click)="auth.logout()">Sign out</button>
      } @else {
        <a routerLink="/login">Sign in</a>
        <a routerLink="/register" class="pill">Sign up</a>
      }
      <dd-theme-toggle />
    </nav>
  </div></header>
  <main id="main" tabindex="-1"><router-outlet /></main>
  <footer><div class="wrap"><dd-logo /><span>Discover, book and manage events.</span></div></footer>`,
  styles: [`:host{display:flex;flex-direction:column;min-height:100vh;background:var(--dd-bg)}
    .top{background:var(--dd-surface);border-bottom:1px solid var(--dd-border);position:sticky;top:0;z-index:20}
    .wrap{max-width:1180px;margin:0 auto;padding:0 20px;display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:64px}
    nav{display:flex;align-items:center;gap:20px;font-weight:500;flex-wrap:wrap;justify-content:flex-end}
    nav a.on{color:var(--dd-primary-text)}.pill{background:var(--dd-primary-strong);color:#fff;border-radius:999px;padding:9px 18px;font-weight:600}
    .link{background:none;border:0;color:var(--dd-text-muted);font-weight:500}
    main{flex:1;outline:none}footer{background:var(--dd-navy);color:#fff;margin-top:40px}footer .wrap{min-height:80px;color:var(--dd-track);justify-content:flex-start;gap:24px}
    footer dd-logo{color:#fff}@media(max-width:560px){nav{gap:12px;font-size:13px}}`],
})
export class PublicShellComponent { auth = inject(AuthService); }
