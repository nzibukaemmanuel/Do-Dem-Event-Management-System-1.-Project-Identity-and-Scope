export type Role = 'ADMIN' | 'ORGANIZER' | 'ATTENDEE' | 'STAFF' | 'OPERATIONS' | 'FINANCE' | 'SUPPORT' | 'CLIENT_RELATIONS' | 'MARKETING';

export interface PageDto<T> { content: T[]; page: number; size: number; totalElements: number; totalPages: number; }

export interface User { id: number; email: string; fullName: string; phone?: string; avatarUrl?: string; role: Role; enabled: boolean; mustChangePassword?: boolean; }
export interface Client { userId: number; clientId: number | null; companyName: string; contactName: string; email: string; phone?: string; website?: string; country?: string; address?: string; notes?: string; enabled: boolean; since: string; events: number; upcomingEvents: number; ticketsSold: number; revenue: number; }
export interface CreatedClient { client: Client; temporaryPassword: string; }
export interface ClientEvent { id: number; title: string; lifecycle: Lifecycle; startAt: string; endAt: string; timezone: string; location?: string; team: StaffMember[]; activities: Activity[]; }
export interface CreatedStaff { user: User; temporaryPassword: string; }
export interface AuthResponse { accessToken: string; refreshToken: string; expiresIn: number; user: User; }

export interface Category { id: number; name: string; slug: string; }
export interface Venue { id: number; name: string; address?: string; city: string; country?: string; capacity?: number; }

export type EventStatus = 'DRAFT' | 'PUBLISHED' | 'CANCELLED';
export type Lifecycle = 'DRAFT' | 'CANCELLED' | 'UPCOMING' | 'ONGOING' | 'COMPLETED';

export interface TicketType {
  id: number; eventId: number; name: string; description?: string; price: number; totalQuantity: number;
  sold: number; reserved: number; available: number; maxPerBooking: number; salesStartAt?: string; salesEndAt?: string;
  active: boolean; onSale: boolean; revenue: number;
}
export interface TicketTypeRequest {
  name: string; description?: string; price: number; totalQuantity: number; maxPerBooking: number;
  salesStartAt?: string | null; salesEndAt?: string | null; active?: boolean;
}

export interface EventDto {
  id: number; title: string; description?: string; bannerUrl?: string; categoryId: number; categoryName: string;
  venueId?: number; venueName?: string; location?: string; startAt: string; endAt: string; capacity: number;
  salesStartAt?: string; salesEndAt?: string; cancellationPolicy?: string; status: EventStatus; lifecycle: Lifecycle;
  featured: boolean; organizerId: number; organizerName: string; ticketsSold: number; ticketsAvailable: number;
  minPrice?: number; salesOpen: boolean; ticketTypes?: TicketType[]; images?: string[]; timezone: string; currency: string;
}
export interface EventRequest {
  title: string; description?: string; categoryId: number; venueId?: number | null; location?: string;
  startAt: string; endAt: string; capacity: number; salesStartAt?: string | null; salesEndAt?: string | null;
  cancellationPolicy?: string; bannerUrl?: string; featured?: boolean; timezone?: string; currency?: string;
}
export interface ExchangeRate { currency: string; rateToBase: number; updatedAt: string; autoUpdate: boolean; source: string; }
export interface CurrencyOverview { base: string; rates: ExchangeRate[]; feedEnabled: boolean; }
export interface StaffMember { userId: number; email: string; fullName: string; }
export interface Activity { id: number; eventId: number; title: string; description?: string; startsAt: string; endsAt?: string; team: StaffMember[]; }

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED' | 'REFUNDED';
export type PaymentStatus = 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';
export type TicketStatus = 'VALID' | 'CHECKED_IN' | 'CANCELLED';

export interface TicketDto {
  id: number; code: string; attendeeName: string; attendeeEmail?: string; status: TicketStatus; ticketTypeId: number;
  ticketTypeName: string; eventId: number; eventTitle: string; eventStart: string; location?: string; bookingReference: string;
}
export interface BookingItem { ticketTypeId: number; ticketTypeName: string; quantity: number; unitPrice: number; lineTotal: number; }
export interface Booking {
  id: number; reference: string; eventId: number; eventTitle: string; eventStart: string; eventEnd: string; eventLocation?: string;
  eventBanner?: string; customerName: string; customerEmail: string; customerPhone?: string; items: BookingItem[]; ticketCount: number;
  subtotal: number; fees: number; totalAmount: number; currency: string; status: BookingStatus; paymentStatus: PaymentStatus;
  refundedAmount: number; expiresAt?: string; createdAt: string; cancelReason?: string; cancellable: boolean;
  cancellationPolicy?: string; tickets: TicketDto[];
}
export interface CheckoutRequest {
  eventId: number; items: { ticketTypeId: number; quantity: number }[]; customerName: string; customerEmail: string;
  customerPhone?: string; attendees?: { name: string; email?: string }[];
}
export interface PaymentInitiated {
  paymentId: number; provider: string; providerRef: string; instructions?: string; redirectUrl?: string;
  status: PaymentStatus; amount: number; currency: string;
}
export interface PaymentMethod { id: string; label: string; }
export interface PaymentRow {
  id: number; bookingReference: string; customer?: string; eventTitle: string; provider: string; method?: string;
  amount: number; refundedAmount: number; currency: string; status: string; createdAt: string;
}

export interface Invoice {
  id: number; number: string; issueDate: string; dueDate: string; subtotal: number; fees: number; total: number; currency: string;
  paymentStatus: PaymentStatus; bookingReference: string; bookingId: number; customerName: string; customerEmail: string;
  eventId: number; eventTitle: string; eventStart: string; lines: { description: string; quantity: number; unitPrice: number; total: number }[];
}

export interface Overview { upcomingEvents: number; totalBookings: number; ticketsSold: number; }
export interface TicketSales { total: number; sold: number; reserved: number; available: number; period: string; }
export interface RevenuePoint { month: string; label: string; revenue: number; profit: number; }
export interface RevenueSeries { totalRevenue: number; totalProfit: number; currency: string; points: RevenuePoint[]; }
export interface Popular { category: string; events: number; ticketsSold: number; percentage: number; }

export interface CalendarItem {
  kind: 'EVENT' | 'ACTIVITY'; id: number; eventId: number; title: string; startAt: string; endAt?: string; status: string;
  category?: string; location?: string; timezone?: string;
}

export interface FinSummary {
  totalRevenue: number; totalRefunds: number; totalExpenses: number; netRevenue: number; netProfit: number; ticketRevenue: number;
  pendingPayments: number; successfulPayments: number; successfulAmount: number; currency: string;
  revenuePerEvent: { label: string; id: number; amount: number }[]; revenuePerMonth: { label: string; amount: number }[];
}
export interface FinTx { id: number; type: 'REVENUE' | 'REFUND' | 'EXPENSE'; amount: number; description?: string; eventId?: number; eventTitle?: string; occurredAt: string; currency: string; baseAmount: number; }

export interface Message { id: number; sender: string; subject: string; body: string; read: boolean; createdAt: string; }
export interface AppNotification { id: number; type: string; title: string; body?: string; read: boolean; createdAt: string; }

export interface GalleryImage { id: number; eventId: number; eventTitle: string; url: string; album: string; caption?: string; createdAt: string; }

export interface Feedback { id: number; eventId: number; eventTitle: string; customerName: string; rating: number; comment?: string; response?: string; createdAt: string; }
export interface FeedbackSummary { average: number; count: number; perEvent: { eventId: number; eventTitle: string; average: number; count: number }[]; }

export type CheckInResult = 'CHECKED_IN' | 'ALREADY_CHECKED_IN' | 'WRONG_EVENT' | 'CANCELLED' | 'INVALID';
export interface CheckInStats { total: number; checkedIn: number; remaining: number; percentage: number; }
export interface CheckInOutcome { success: boolean; result: CheckInResult; message: string; ticket?: TicketDto; checkedAt?: string; stats: CheckInStats; }
export interface DoorEvent { id: number; title: string; startAt: string; endAt: string; location?: string; timezone?: string; }

export interface SearchResults { events: { id: number; title: string; subtitle?: string }[]; bookings: { id: number; title: string; subtitle?: string }[]; }
