import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { AuthService } from './core/authentication/auth.service';
import { authGuard, guestGuard, roleGuard } from './core/guards/auth.guards';

/** Lazy-loaded feature routes. Server-side authorization is the source of truth; guards are UX. */
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/public-shell/public-shell').then(m => m.PublicShellComponent),
    children: [
      { path: '', title: 'Do-Dem · Discover events', loadComponent: () => import('./public/event-discovery/discovery').then(m => m.DiscoveryComponent) },
      { path: 'events/:id', title: 'Event · Do-Dem', loadComponent: () => import('./public/event-details/event-details').then(m => m.EventDetailsComponent) },
      { path: 'checkout/:id', title: 'Checkout · Do-Dem', loadComponent: () => import('./public/ticket-checkout/checkout').then(m => m.CheckoutComponent) },
      { path: 'booking/:reference', title: 'Booking · Do-Dem', loadComponent: () => import('./public/booking-confirmation/confirmation').then(m => m.ConfirmationComponent) },
      { path: 'login', title: 'Sign in · Do-Dem', canActivate: [guestGuard], loadComponent: () => import('./public/auth/login').then(m => m.LoginComponent) },
      { path: 'register', title: 'Sign up · Do-Dem', canActivate: [guestGuard], loadComponent: () => import('./public/auth/register').then(m => m.RegisterComponent) },
      {
        path: 'account', canActivate: [authGuard, roleGuard('ATTENDEE', 'ORGANIZER', 'ADMIN')],
        loadComponent: () => import('./features/account/account-layout').then(m => m.AccountLayoutComponent),
        children: [
          { path: '', title: 'My account · Do-Dem', loadComponent: () => import('./features/account/account-home').then(m => m.AccountHomeComponent) },
          { path: 'bookings', title: 'My bookings · Do-Dem', loadComponent: () => import('./features/account/my-bookings').then(m => m.MyBookingsComponent) },
          { path: 'bookings/:id', title: 'Booking · Do-Dem', loadComponent: () => import('./features/account/my-booking-detail').then(m => m.MyBookingDetailComponent) },
          { path: 'payments', title: 'Payments · Do-Dem', loadComponent: () => import('./features/account/my-payments').then(m => m.MyPaymentsComponent) },
          { path: 'feedback', title: 'My feedback · Do-Dem', loadComponent: () => import('./features/account/my-feedback').then(m => m.MyFeedbackComponent) },
          { path: 'profile', title: 'Profile · Do-Dem', loadComponent: () => import('./features/settings/settings').then(m => m.SettingsComponent) },
        ],
      },
    ],
  },
  {
    path: 'app',
    canActivate: [authGuard, roleGuard('ADMIN', 'ORGANIZER', 'STAFF')],
    loadComponent: () => import('./layout/dashboard-layout/dashboard-layout').then(m => m.DashboardLayoutComponent),
    children: [
      { path: '', pathMatch: 'full', canActivate: [() => { const a = inject(AuthService); return inject(Router).createUrlTree([a.homeFor(a.role())]); }], children: [] },
      {
        path: '', canActivate: [roleGuard('ADMIN', 'ORGANIZER')], children: [
          { path: 'dashboard', title: 'Dashboard · Do-Dem', data: { title: 'Dashboard', subtitle: 'welcome' }, loadComponent: () => import('./features/dashboard/dashboard').then(m => m.DashboardComponent) },
          { path: 'events', title: 'Events · Do-Dem', data: { title: 'Events', subtitle: 'Create, publish and manage your events' }, loadComponent: () => import('./features/events/event-list').then(m => m.EventListComponent) },
          { path: 'events/new', title: 'New event · Do-Dem', data: { title: 'New event' }, loadComponent: () => import('./features/events/event-form').then(m => m.EventFormComponent) },
          { path: 'events/:id', title: 'Event · Do-Dem', data: { title: 'Event details' }, loadComponent: () => import('./features/events/event-detail').then(m => m.EventDetailComponent) },
          { path: 'events/:id/edit', title: 'Edit event · Do-Dem', data: { title: 'Edit event' }, loadComponent: () => import('./features/events/event-form').then(m => m.EventFormComponent) },
          { path: 'calendar', title: 'Calendar · Do-Dem', data: { title: 'Calendar', subtitle: 'Your event schedule' }, loadComponent: () => import('./features/calendar/calendar').then(m => m.CalendarComponent) },
          { path: 'bookings', title: 'Bookings · Do-Dem', data: { title: 'Bookings', subtitle: 'Orders, payments and refunds' }, loadComponent: () => import('./features/bookings/bookings').then(m => m.BookingsComponent) },
          { path: 'invoices', title: 'Invoices · Do-Dem', data: { title: 'Invoices' }, loadComponent: () => import('./features/invoices/invoices').then(m => m.InvoicesComponent) },
          { path: 'inbox', title: 'Inbox · Do-Dem', data: { title: 'Inbox' }, loadComponent: () => import('./features/inbox/inbox').then(m => m.InboxComponent) },
          { path: 'financials', title: 'Financials · Do-Dem', data: { title: 'Financials', subtitle: 'Revenue, refunds and expenses' }, loadComponent: () => import('./features/financials/financials').then(m => m.FinancialsComponent) },
          { path: 'gallery', title: 'Gallery · Do-Dem', data: { title: 'Gallery' }, loadComponent: () => import('./features/gallery/gallery').then(m => m.GalleryComponent) },
          { path: 'feedback', title: 'Feedback · Do-Dem', data: { title: 'Feedback' }, loadComponent: () => import('./features/feedback/feedback').then(m => m.FeedbackComponent) },
        ],
      },
      { path: 'check-in', title: 'Check-in · Do-Dem', data: { title: 'Check-in', subtitle: 'Scan tickets at the door' }, loadComponent: () => import('./features/check-in/check-in').then(m => m.CheckInComponent) },
      { path: 'settings', title: 'Settings · Do-Dem', data: { title: 'Settings' }, loadComponent: () => import('./features/settings/settings').then(m => m.SettingsComponent) },
      { path: 'admin/currencies', title: 'Currencies · Do-Dem', canActivate: [roleGuard('ADMIN')], data: { title: 'Currencies', subtitle: 'Exchange rates for multi-currency events' }, loadComponent: () => import('./features/admin/currencies').then(m => m.CurrenciesComponent) },
      { path: 'admin/clients', title: 'Clients · Do-Dem', canActivate: [roleGuard('ADMIN')], data: { title: 'Clients', subtitle: 'Event owners on the platform' }, loadComponent: () => import('./features/admin/clients').then(m => m.ClientsComponent) },
      { path: 'admin/clients/:userId', title: 'Client · Do-Dem', canActivate: [roleGuard('ADMIN')], data: { title: 'Client', subtitle: 'Events and teams' }, loadComponent: () => import('./features/admin/client-detail').then(m => m.ClientDetailComponent) },
      { path: 'admin/users', title: 'Users · Do-Dem', canActivate: [roleGuard('ADMIN')], data: { title: 'Users', subtitle: 'Your team and their roles' }, loadComponent: () => import('./features/admin/users').then(m => m.UsersComponent) },
    ],
  },
  { path: '**', redirectTo: '' },
];
