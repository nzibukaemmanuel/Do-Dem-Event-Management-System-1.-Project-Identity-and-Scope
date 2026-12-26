package com.dodem.bookings;

import com.dodem.security.Allow;
import com.dodem.bookings.BookingDtos.*;
import com.dodem.bookings.BookingQueryService.Filter;
import com.dodem.common.ApiException;
import com.dodem.common.PageDto;
import com.dodem.users.Role;
import com.dodem.payments.PaymentService;
import com.dodem.payments.PaymentStatus;
import com.dodem.security.AuthUser;
import com.dodem.security.CurrentUser;
import jakarta.validation.Valid;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Organizer / admin booking management. */
@RestController
@RequestMapping("/api/bookings")
@RequiredArgsConstructor
@PreAuthorize(Allow.BOOKING_VIEW)
public class BookingController {
    private final BookingQueryService queries;
    private final BookingCancellationService cancellation;
    private final PaymentService payments;

    @GetMapping
    public PageDto<BookingDto> list(@RequestParam(required = false) String q, @RequestParam(required = false) Long eventId,
                                    @RequestParam(required = false) BookingStatus status, @RequestParam(required = false) PaymentStatus paymentStatus,
                                    @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                    @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                    @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        return queries.search(CurrentUser.require(), new Filter(q, eventId, status, paymentStatus, from, to), Math.max(page, 0), Math.max(size, 1));
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> export(@RequestParam(required = false) String q, @RequestParam(required = false) Long eventId,
                                         @RequestParam(required = false) BookingStatus status, @RequestParam(required = false) PaymentStatus paymentStatus,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return queries.export(CurrentUser.require(), new Filter(q, eventId, status, paymentStatus, from, to));
    }

    @GetMapping("/{id}")
    public BookingDto get(@PathVariable Long id) { return queries.organizerGet(id, CurrentUser.require()); }

    @PreAuthorize(Allow.BOOKING_CANCEL)
    @PostMapping("/{id}/cancel")
    public BookingDto cancel(@PathVariable Long id, @Valid @RequestBody(required = false) CancelRequest r) {
        AuthUser u = CurrentUser.require();
        Booking booking = queries.organizerBooking(id, u);
        // cancelling a paid booking refunds it, which support officers may not do
        if (u.role() == Role.SUPPORT && (booking.getPaymentStatus() == PaymentStatus.SUCCESSFUL || booking.getPaymentStatus() == PaymentStatus.PARTIALLY_REFUNDED))
            throw ApiException.forbidden("This booking has been paid. Ask a finance officer to cancel and refund it");
        cancellation.cancel(id, r == null ? null : r.reason(), u.id(), false);
        return queries.organizerGet(id, u);
    }

    @PreAuthorize(Allow.MONEY)
    @PostMapping("/{id}/refund") @Transactional
    public BookingDto refund(@PathVariable Long id, @Valid @RequestBody RefundRequest r) {
        AuthUser u = CurrentUser.require();
        Booking b = queries.organizerBooking(id, u);
        payments.refund(b, r.amount(), r.reason(), u.id());
        return queries.organizerGet(id, u);
    }
}
