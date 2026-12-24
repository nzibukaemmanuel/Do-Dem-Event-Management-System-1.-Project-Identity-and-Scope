import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, startWith } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '../../core/authentication/auth.service';
import { HeaderComponent } from '../header/header';
import { SkipLinkComponent } from '../../shared/components/skip-link';
import { SidebarComponent } from '../sidebar/sidebar';

@Component({
  selector: 'dd-dashboard-layout',
  imports: [RouterOutlet, SidebarComponent, HeaderComponent, SkipLinkComponent],
  template: `
  <dd-skip-link />
  <div class="shell">
    <aside [class.open]="menuOpen()"><dd-sidebar (navigate)="menuOpen.set(false)" /></aside>
    @if (menuOpen()) {<div class="scrim" (click)="menuOpen.set(false)"></div>}
    <div class="main">
      <dd-header [title]="title()" [subtitle]="subtitle()" (toggleMenu)="menuOpen.set(true)" />
      <main id="main" tabindex="-1"><router-outlet /></main>
    </div>
  </div>`,
  styles: [`.shell{display:grid;grid-template-columns:var(--dd-sidebar-width) minmax(0,1fr);min-height:100vh;background:var(--dd-bg)}
    aside{position:sticky;top:0;height:100vh;border-right:1px solid var(--dd-border)}
    .main{padding:18px 22px 28px;min-width:0;display:flex;flex-direction:column;gap:18px}
    main{min-width:0;outline:none}.scrim{display:none}
    @media (max-width:1100px){.shell{grid-template-columns:minmax(0,1fr)}
      aside{position:fixed;z-index:100;left:0;top:0;width:260px;transform:translateX(-100%);transition:transform .2s;box-shadow:0 0 40px rgba(0,0,0,.2)}
      aside.open{transform:none}.scrim{display:block;position:fixed;inset:0;background:rgba(23,24,45,.4);z-index:90}
      .main{padding:12px}}`],
})
export class DashboardLayoutComponent {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private auth = inject(AuthService);
  menuOpen = signal(false);
  private nav = toSignal(this.router.events.pipe(filter(e => e instanceof NavigationEnd), startWith(null)));

  private data() {
    this.nav();
    let r = this.route;
    while (r.firstChild) r = r.firstChild;
    return r.snapshot.data;
  }
  title() { return (this.data()['title'] as string) ?? 'Do-Dem'; }
  subtitle() {
    const s = this.data()['subtitle'] as string | undefined;
    return s === 'welcome' ? `Hello ${(this.auth.user()?.fullName ?? '').split(' ')[0]}, welcome back!` : (s ?? '');
  }
}
