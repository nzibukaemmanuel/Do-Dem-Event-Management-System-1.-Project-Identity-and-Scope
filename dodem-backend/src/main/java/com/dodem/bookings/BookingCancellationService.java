package com.dodem.bookings;

import com.dodem.common.ApiException;
import com.dodem.common.AuditService;
import com.dodem.config.AppProperties;
import com.dodem.events.Event;
import com.dodem.notifications.NotificationService;
import com.dodem.payments.PaymentService;
import com.dodem.payments.PaymentStatus;
import com.dodem.tickets.TicketService;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class BookingCancellationService {
    private final BookingRepository bookings;
    private final PaymentService payments;
    private final TicketService tickets;
    private final NotificationService notifications;
    private final AuditService audit;
    private final AppProperties props;

    /**
     * Cancels a booking. Paid bookings are refunded in full.
     * @param enforcePolicy true for attendee self-service: refused inside the cancellation cut-off window.
     */
    public void cancel(Long bookingId, String reason, Long actorId, boolean enforcePolicy) {
        Booking b = bookings.findByIdForUpdate(bookingId).orElseThrow(() -> ApiException.notFound("Booking"));
        cancelLocked(b, reason, actorId, enforcePolicy);
    }

    private void cancelLocked(Booking b, String reason, Long actorId, boolean enforcePolicy) {
        switch (b.getStatus()) {
            case PENDING -> { b.setStatus(BookingStatus.CANCELLED); b.setCancelReason(reason); b.setExpiresAt(null); }
            case CONFIRMED -> {
                Instant cutoff = b.getEvent().getStartAt().minus(props.booking().cancellationCutoff());
                if (enforcePolicy && !Instant.now().isBefore(cutoff))
                    throw ApiException.badRequest("Bookings can only be cancelled up to " + props.booking().cancellationCutoff().toHours()
                        + " hours before the event starts. Please contact the organizer.");
                b.setCancelReason(reason);
                if (b.getPaymentStatus() == PaymentStatus.SUCCESSFUL || b.getPaymentStatus() == PaymentStatus.PARTIALLY_REFUNDED) {
                    payments.refund(b, null, reason, actorId); // sets REFUNDED + cancels tickets
                } else {
                    b.setStatus(BookingStatus.CANCELLED);
                    tickets.cancelFor(b);
                }
            }
            default -> throw ApiException.conflict("Booking is already " + b.getStatus().name().toLowerCase());
        }
        audit.log(actorId, "BOOKING_CANCELLED", "Booking", b.getId(), reason);
        notifications.notify(b.getUserId(), b.getCustomerEmail(), b.getCustomerPhone(), "BOOKING_CANCELLED",
            "Booking cancelled: " + b.getEvent().getTitle(), "Booking " + b.getReference() + " was cancelled."
                + (reason == null ? "" : " Reason: " + reason));
    }

    /** Used when an organizer cancels a whole event: every live booking is cancelled and refunded. */
    public void cancelAllForEvent(Event e, String reason, Long actorId) {
        List<Booking> live = bookings.findByEventIdAndStatusIn(e.getId(), List.of(BookingStatus.PENDING, BookingStatus.CONFIRMED));
        for (Booking b : live) {
            Booking locked = bookings.findByIdForUpdate(b.getId()).orElseThrow();
            cancelLocked(locked, reason, actorId, false);
        }
    }
}
