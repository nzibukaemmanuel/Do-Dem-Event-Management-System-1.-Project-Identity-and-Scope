import { Component, computed, inject, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ACCESS } from '../../core/models/roles';
import { AuthService } from '../../core/authentication/auth.service';
import { IconComponent } from '../../shared/components/icon';
import { LogoComponent } from '../logo';

interface Item { label: string; icon: string; link: string; roles: string[]; }
const ITEMS: Item[] = [
  { label: 'Dashboard', icon: 'dashboard', link: '/app/dashboard', roles: ACCESS.dashboard },
  { label: 'Bookings', icon: 'bookings', link: '/app/bookings', roles: ACCESS.bookingView },
  { label: 'Invoices', icon: 'invoices', link: '/app/invoices', roles: ACCESS.money },
  { label: 'Inbox', icon: 'inbox', link: '/app/inbox', roles: ACCESS.inbox },
  { label: 'Calendar', icon: 'calendar', link: '/app/calendar', roles: ACCESS.eventManage },
  { label: 'Events', icon: 'events', link: '/app/events', roles: ACCESS.eventView },
  { label: 'Financials', icon: 'financials', link: '/app/financials', roles: ACCESS.money },
  { label: 'Gallery', icon: 'gallery', link: '/app/gallery', roles: ACCESS.promotion },
  { label: 'Feedback', icon: 'feedback', link: '/app/feedback', roles: ACCESS.promotion },
  { label: 'Check-in', icon: 'scan', link: '/app/check-in', roles: ACCESS.checkIn },
  { label: 'Clients', icon: 'users', link: '/app/admin/clients', roles: ACCESS.clients },
  { label: 'Currencies', icon: 'financials', link: '/app/admin/currencies', roles: ACCESS.currency },
  { label: 'Users', icon: 'users', link: '/app/admin/users', roles: ACCESS.team },
];

@Component({
  selector: 'dd-sidebar',
  imports: [RouterLink, RouterLinkActive, IconComponent, LogoComponent],
  template: `
    <a class="brand" routerLink="/"><dd-logo /></a>
    <nav aria-label="Main">
      @for (i of items(); track i.link) {
        <a [routerLink]="i.link" routerLinkActive="active" (click)="navigate.emit()"><dd-icon [name]="i.icon" /><span>{{ i.label }}</span></a>
      }
    </nav>`,
  styles: [`:host{display:flex;flex-direction:column;height:100%;background:var(--dd-sidebar);padding:22px 0}
    .brand{padding:0 24px 26px;display:block}
    nav{display:flex;flex-direction:column;gap:2px;overflow:auto}
    nav a{position:relative;display:flex;align-items:center;gap:14px;padding:12px 24px;color:var(--dd-text);font-weight:500}
    nav a:hover{background:rgba(244,123,50,.06)}
    nav a.active{color:var(--dd-primary-text);font-weight:600}
    nav a.active::before{content:'';position:absolute;left:0;top:8px;bottom:8px;width:3px;border-radius:0 3px 3px 0;background:var(--dd-primary)}`],
})
export class SidebarComponent {
  private auth = inject(AuthService);
  navigate = output<void>();
  items = computed(() => ITEMS.filter(i => i.roles.includes(this.auth.role() ?? '')));
}
