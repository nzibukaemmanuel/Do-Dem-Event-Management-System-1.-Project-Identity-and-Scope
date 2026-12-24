import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'dd-account-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `<div class="page">
    <h1>My account</h1>
    <nav class="tabs" aria-label="Account sections">
      <a routerLink="/account" routerLinkActive="on" [routerLinkActiveOptions]="{exact:true}">Overview</a>
      <a routerLink="/account/bookings" routerLinkActive="on">Bookings</a>
      <a routerLink="/account/payments" routerLinkActive="on">Payments</a>
      <a routerLink="/account/feedback" routerLinkActive="on">Feedback</a>
      <a routerLink="/account/profile" routerLinkActive="on">Profile</a>
    </nav>
    <router-outlet />
  </div>`,
  styles: [`.page{max-width:1100px;margin:0 auto;padding:24px 20px}h1{font-size:28px;margin-bottom:16px}
    .tabs{display:flex;gap:6px;overflow-x:auto;border-bottom:1px solid var(--dd-border);margin-bottom:22px;scrollbar-width:none}
    .tabs a{padding:11px 16px;min-height:44px;font-weight:600;color:var(--dd-text-muted);border-bottom:3px solid transparent;white-space:nowrap}
    .tabs a.on{color:var(--dd-primary-text);border-bottom-color:var(--dd-primary)}`],
})
export class AccountLayoutComponent {}
