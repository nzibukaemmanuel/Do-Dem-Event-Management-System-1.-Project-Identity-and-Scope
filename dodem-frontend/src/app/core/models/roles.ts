import { Role } from './api.models';

/** Positions an admin can give a team member. STAFF is the check-in officer. */
export const TEAM_ROLES: Role[] = ['ADMIN', 'OPERATIONS', 'FINANCE', 'SUPPORT', 'CLIENT_RELATIONS', 'MARKETING', 'STAFF'];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'System Admin', OPERATIONS: 'Operations Officer', FINANCE: 'Finance Officer', SUPPORT: 'Support Officer',
  CLIENT_RELATIONS: 'Client Relations Officer', MARKETING: 'Marketing Officer', STAFF: 'Check-in Officer',
  ORGANIZER: 'Organizer', ATTENDEE: 'Attendee',
};

export const ROLE_HINTS: Partial<Record<Role, string>> = {
  ADMIN: 'Full access, including managing the team and clients.',
  OPERATIONS: 'Events, calendar, venues and attendees.',
  FINANCE: 'Financials, invoices, payments, refunds and currencies.',
  SUPPORT: 'Bookings (no refunds), attendees and inbox.',
  CLIENT_RELATIONS: 'Onboards and looks after organizers.',
  MARKETING: 'Gallery, banners, featured events and feedback.',
  STAFF: 'Ticket check-in for the events they are assigned to.',
};

/** Who sees which part of the workspace. UX only: the backend's Allow class enforces the same table. */
export const ACCESS = {
  dashboard: ['ADMIN', 'ORGANIZER'],
  eventView: ['ADMIN', 'ORGANIZER', 'OPERATIONS', 'SUPPORT', 'MARKETING'],
  eventManage: ['ADMIN', 'ORGANIZER', 'OPERATIONS'],
  eventOwn: ['ADMIN', 'ORGANIZER'],
  eventFeature: ['ADMIN', 'MARKETING'],
  attendees: ['ADMIN', 'ORGANIZER', 'OPERATIONS', 'SUPPORT'],
  money: ['ADMIN', 'ORGANIZER', 'FINANCE'],
  bookingView: ['ADMIN', 'ORGANIZER', 'FINANCE', 'SUPPORT'],
  bookingCancel: ['ADMIN', 'ORGANIZER', 'SUPPORT'],
  inbox: ['ADMIN', 'ORGANIZER', 'FINANCE', 'SUPPORT'],
  promotion: ['ADMIN', 'ORGANIZER', 'MARKETING'],
  checkIn: ['ADMIN', 'ORGANIZER', 'STAFF'],
  clients: ['ADMIN', 'CLIENT_RELATIONS'],
  currency: ['ADMIN', 'FINANCE'],
  team: ['ADMIN'],
} satisfies Record<string, Role[]>;
