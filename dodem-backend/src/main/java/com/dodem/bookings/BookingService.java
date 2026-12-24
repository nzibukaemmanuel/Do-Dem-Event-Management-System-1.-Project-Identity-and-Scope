package com.dodem.bookings;

import com.dodem.attendees.Attendee;
import com.dodem.attendees.AttendeeRepository;
import com.dodem.bookings.BookingDtos.*;
import com.dodem.common.ApiException;
import com.dodem.common.AuditService;
import com.dodem.config.AppProperties;
import com.dodem.events.Event;
import com.dodem.events.EventRepository;
import com.dodem.invoices.InvoiceService;
import com.dodem.notifications.NotificationService;
import com.dodem.payments.PaymentStatus;
import com.dodem.security.AuthUser;
import com.dodem.tickets.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class BookingService {
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final BookingRepository bookings;
    private final EventRepository events;
    private final TicketTypeRepository types;
    private final InventoryService inventory;
    private final AttendeeRepository attendees;
    private final TicketService ticketService;
    private final InvoiceService invoices;
    private final NotificationService notifications;
    private final BookingMapper mapper;
    private final AppProperties props;
    private final AuditService audit;
    private final com.dodem.currency.CurrencyService currencies;
    /** Flat fee per paid booking, stated in the base currency and converted into the booking currency. */
    @org.springframework.beans.factory.annotation.Value("${dodem.booking.fixed-fee:0}") private BigDecimal fixedFee = BigDecimal.ZERO;

    /**
     * Creates a PENDING booking holding inventory for the reservation window.
     * Prices, totals and availability are always computed here, never taken from the client.
     * The event row is locked first, then ticket types in id order: bookings for one event are serialized,
     * so inventory can never be oversold.
     */
    public BookingDto create(CheckoutRequest r, AuthUser user) {
        Instant now = Instant.now();
        Event event = events.findByIdForUpdate(r.eventId()).orElseThrow(() -> ApiException.notFound("Event"));
        if (!event.salesOpen(now)) throw ApiException.conflict("Ticket sales are not open for this event");

        Map<Long, Integer> wanted = new TreeMap<>();
        for (CheckoutItem i : r.items()) wanted.merge(i.ticketTypeId(), i.quantity(), Integer::sum);
        List<TicketType> locked = types.lockAllById(wanted.keySet());
        if (locked.size() != wanted.size()) throw ApiException.badRequest("Unknown ticket type");

        Map<Long, InventoryService.Counts> counts = inventory.counts(wanted.keySet());
        int totalQty = 0;
        BigDecimal subtotal = BigDecimal.ZERO;
        Booking b = new Booking();
        for (TicketType t : locked) {
            int qty = wanted.get(t.getId());
            if (!t.getEvent().getId().equals(event.getId())) throw ApiException.badRequest("Ticket type does not belong to this event");
            if (!t.onSale(now)) throw ApiException.conflict("\"" + t.getName() + "\" is not currently on sale");
            if (qty > t.getMaxPerBooking()) throw ApiException.badRequest("You can book at most " + t.getMaxPerBooking() + " \"" + t.getName() + "\" tickets at once");
            long available = t.getTotalQuantity() - counts.get(t.getId()).held();
            if (qty > available) throw ApiException.conflict(available <= 0 ? "\"" + t.getName() + "\" is sold out"
                : "Only " + available + " \"" + t.getName() + "\" tickets are left");
            BookingItem item = new BookingItem();
            item.setBooking(b); item.setTicketType(t); item.setQuantity(qty); item.setUnitPrice(t.getPrice());
            b.getItems().add(item);
            subtotal = subtotal.add(t.getPrice().multiply(BigDecimal.valueOf(qty)));
            totalQty += qty;
        }
        if (inventory.heldForEvent(event.getId()) + totalQty > event.getCapacity())
            throw ApiException.conflict("Not enough capacity left for this event");

        List<AttendeeInput> who = r.attendees() == null ? List.of() : r.attendees();
        if (!who.isEmpty() && who.size() != totalQty) throw ApiException.badRequest("Provide attendee details for every ticket (" + totalQty + ") or none");

        BigDecimal pct = props.booking().serviceFeePercent().add(props.booking().taxPercent());
        String currency = currencies.effective(event.getCurrency());
        BigDecimal rate = currencies.rateToBase(currency);
        BigDecimal fees = subtotal.multiply(pct).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP)
            .add(fixedFeeFor(subtotal, rate));
        BigDecimal total = subtotal.add(fees).setScale(2, RoundingMode.HALF_UP);

        b.setReference(newReference());
        b.setEvent(event);
        b.setUserId(user == null ? null : user.id());
        b.setCustomerName(r.customerName().trim());
        b.setCustomerEmail(r.customerEmail().trim().toLowerCase());
        b.setCustomerPhone(r.customerPhone());
        b.setSubtotal(subtotal.setScale(2, RoundingMode.HALF_UP));
        b.setFees(fees);
        b.setTotalAmount(total);
        b.setCurrency(currency);
        b.setExchangeRate(rate);
        b.setExpiresAt(now.plus(props.booking().reservationTtl()));
        bookings.save(b);
        for (int i = 0; i < who.size(); i++) attendees.save(new Attendee(b.getId(), i, who.get(i).name().trim(), who.get(i).email()));

        if (total.signum() == 0) { // free booking: no payment to verify, confirm immediately
            b.setPaymentStatus(PaymentStatus.SUCCESSFUL);
            confirm(b);
        }
        audit.log(user == null ? null : user.id(), "BOOKING_CREATED", "Booking", b.getId(), b.getReference() + " total=" + total);
        return mapper.dto(b, true);
    }

    /** Marks the booking confirmed, issues tickets and the invoice, and notifies people. Idempotent. */
    public void confirm(Booking b) {
        b.setStatus(BookingStatus.CONFIRMED);
        b.setExpiresAt(null);
        ticketService.issueFor(b);
        if (b.getTotalAmount().signum() > 0) invoices.createFor(b);
        Event e = b.getEvent();
        notifications.notify(b.getUserId(), b.getCustomerEmail(), b.getCustomerPhone(), "BOOKING_CONFIRMED",
            "Booking confirmed: " + e.getTitle(),
            "Your booking " + b.getReference() + " for " + e.getTitle() + " is confirmed. Your " + b.ticketCount() + " ticket(s) are ready to download.");
        notifications.notify(e.getOrganizer().getId(), null, null, "NEW_BOOKING", "New booking for " + e.getTitle(),
            b.getCustomerName() + " booked " + b.ticketCount() + " ticket(s) (" + b.getReference() + ").");
    }

    /** A payment arrived after the reservation expired: re-reserve if inventory still allows it. */
    public boolean reinstateAndConfirm(Booking b) {
        Instant now = Instant.now();
        Event event = events.findByIdForUpdate(b.getEvent().getId()).orElseThrow();
        if (event.getStatus() != com.dodem.events.EventStatus.PUBLISHED || !event.getEndAt().isAfter(now)) return false;
        List<Long> ids = b.getItems().stream().map(i -> i.getTicketType().getId()).sorted().toList();
        types.lockAllById(ids);
        Map<Long, InventoryService.Counts> counts = inventory.counts(ids);
        int qty = 0;
        for (BookingItem i : b.getItems()) {
            if (i.getQuantity() > i.getTicketType().getTotalQuantity() - counts.get(i.getTicketType().getId()).held()) return false;
            qty += i.getQuantity();
        }
        if (inventory.heldForEvent(event.getId()) + qty > event.getCapacity()) return false;
        confirm(b);
        return true;
    }

    /** Releases the inventory of one lapsed reservation. */
    public void expire(Long bookingId) {
        bookings.findByIdForUpdate(bookingId).filter(b -> b.getStatus() == BookingStatus.PENDING
            && b.getExpiresAt() != null && b.getExpiresAt().isBefore(Instant.now())).ifPresent(b -> {
            b.setStatus(BookingStatus.EXPIRED);
            audit.log(null, "BOOKING_EXPIRED", "Booking", b.getId(), b.getReference());
        });
    }

    private String newReference() {
        String ref;
        do {
            StringBuilder sb = new StringBuilder("DD-");
            for (int i = 0; i < 8; i++) sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
            ref = sb.toString();
        } while (bookings.existsByReference(ref));
        return ref;
    }

    /** Free orders carry no fee. The flat fee is converted at the same rate that is frozen on the booking. */
    BigDecimal fixedFeeFor(BigDecimal subtotal, BigDecimal rateToBase) {
        if (subtotal.signum() <= 0 || fixedFee == null || fixedFee.signum() <= 0) return BigDecimal.ZERO;
        return fixedFee.divide(rateToBase, 2, RoundingMode.HALF_UP);
    }
}
