package com.dodem.bookings;

import com.dodem.bookings.BookingDtos.*;
import com.dodem.common.ApiException;
import com.dodem.common.PageDto;
import com.dodem.invoices.InvoiceService;
import com.dodem.payments.Payment;
import com.dodem.payments.PaymentRepository;
import com.dodem.security.AuthUser;
import com.dodem.security.CurrentUser;
import com.dodem.tickets.TicketPdfService;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** The signed-in attendee's own bookings, tickets and payments. */
@RestController
@RequestMapping("/api/me")
@RequiredArgsConstructor
public class MyBookingsController {
    public record PaymentHistoryDto(Long id, String bookingReference, String eventTitle, String provider, String method,
                                    BigDecimal amount, BigDecimal refundedAmount, String currency, String status, Instant createdAt) {}

    private final BookingQueryService queries;
    private final BookingCancellationService cancellation;
    private final TicketPdfService pdf;
    private final InvoiceService invoices;
    private final PaymentRepository paymentRepo;

    @GetMapping("/bookings")
    public PageDto<BookingDto> list(@RequestParam(defaultValue = "all") String scope, @RequestParam(defaultValue = "0") int page,
                                    @RequestParam(defaultValue = "10") int size) {
        return queries.mine(CurrentUser.require(), scope, Math.max(page, 0), Math.max(size, 1));
    }

    @GetMapping("/bookings/{id}")
    public BookingDto get(@PathVariable Long id) { return queries.ownGet(id, CurrentUser.require()); }

    @PostMapping("/bookings/{id}/cancel")
    public BookingDto cancel(@PathVariable Long id, @Valid @RequestBody(required = false) CancelRequest r) {
        AuthUser u = CurrentUser.require();
        queries.ownBooking(id, u);
        cancellation.cancel(id, r == null || r.reason() == null ? "Cancelled by attendee" : r.reason(), u.id(), true);
        return queries.ownGet(id, u);
    }

    @GetMapping("/bookings/{id}/tickets.pdf")
    public ResponseEntity<byte[]> tickets(@PathVariable Long id) {
        Booking b = queries.ownBooking(id, CurrentUser.require());
        if (b.getStatus() != BookingStatus.CONFIRMED) throw ApiException.conflict("Tickets are available once the booking is confirmed");
        return file("tickets-" + b.getReference() + ".pdf", pdf.forBooking(id));
    }

    @GetMapping("/bookings/{id}/invoice.pdf")
    public ResponseEntity<byte[]> invoice(@PathVariable Long id) {
        queries.ownBooking(id, CurrentUser.require());
        return file("invoice-" + id + ".pdf", invoices.pdfForBooking(id));
    }

    @GetMapping("/payments") @Transactional(readOnly = true)
    public List<PaymentHistoryDto> payments(@RequestParam(defaultValue = "50") int size) {
        AuthUser u = CurrentUser.require();
        return paymentRepo.findAll((r, q, cb) -> cb.equal(r.get("booking").get("userId"), u.id()),
                PageRequest.of(0, Math.min(size, 200), Sort.by("id").descending())).stream().map(this::dto).toList();
    }

    private PaymentHistoryDto dto(Payment p) {
        return new PaymentHistoryDto(p.getId(), p.getBooking().getReference(), p.getBooking().getEvent().getTitle(), p.getProvider(),
            p.getMethod(), p.getAmount(), p.getRefundedAmount(), p.getCurrency(), p.getStatus().name(), p.getCreatedAt());
    }

    private static ResponseEntity<byte[]> file(String name, byte[] data) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name).build().toString()).body(data);
    }
}
