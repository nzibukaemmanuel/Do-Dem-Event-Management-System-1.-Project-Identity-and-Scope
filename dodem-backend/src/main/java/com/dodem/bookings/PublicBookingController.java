package com.dodem.bookings;

import com.dodem.bookings.BookingDtos.*;
import com.dodem.config.AppProperties;
import com.dodem.payments.PaymentService;
import com.dodem.payments.PaymentService.Initiated;
import com.dodem.payments.provider.PaymentProviders;
import com.dodem.payments.provider.SandboxPaymentProvider;
import com.dodem.security.CurrentUser;
import com.dodem.tickets.QrService;
import com.dodem.tickets.TicketPdfService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

/** Customer-facing booking & payment API. Guests are identified by booking reference + email. */
@RestController
@RequestMapping("/api/public")
@RequiredArgsConstructor
public class PublicBookingController {
    public record InitiateRequest(@NotBlank String reference, @NotBlank @Email String email, String provider,
                                  @Size(max = 30) String method, @Size(max = 30) String phone) {}
    public record VerifyRequest(@NotBlank String reference, @NotBlank @Email String email) {}
    public record MethodDto(String id, String label) {}

    private final BookingService bookings;
    private final BookingQueryService queries;
    private final BookingMapper mapper;
    private final PaymentService payments;
    private final PaymentProviders providers;
    private final SandboxPaymentProvider sandbox;
    private final TicketPdfService pdf;
    private final QrService qr;
    private final AppProperties props;

    @GetMapping("/config")
    public Map<String, Object> config() {
        return Map.of("currency", props.booking().currency(), "reservationMinutes", props.booking().reservationTtl().toMinutes());
    }

    @PostMapping("/bookings") @ResponseStatus(HttpStatus.CREATED)
    public BookingDto create(@Valid @RequestBody CheckoutRequest r) { return bookings.create(r, CurrentUser.orNull()); }

    @GetMapping("/bookings/{reference}")
    public BookingDto get(@PathVariable String reference, @RequestParam String email) { return queries.publicGet(reference, email); }

    @GetMapping("/bookings/{reference}/tickets.pdf")
    public ResponseEntity<byte[]> tickets(@PathVariable String reference, @RequestParam String email) {
        Booking b = queries.byReferenceAndEmail(reference, email);
        if (b.getStatus() != BookingStatus.CONFIRMED) throw com.dodem.common.ApiException.conflict("Tickets are available once the booking is confirmed");
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("tickets-" + b.getReference() + ".pdf").build().toString())
            .body(pdf.forBooking(b.getId()));
    }

    @GetMapping(value = "/tickets/{code}/qr.png", produces = MediaType.IMAGE_PNG_VALUE)
    public byte[] qrImage(@PathVariable String code) { return qr.png(code, 360); }

    @GetMapping("/payments/methods")
    public List<MethodDto> methods() { return providers.available().stream().map(p -> new MethodDto(p.id(), p.label())).toList(); }

    @PostMapping("/payments/initiate")
    public Initiated initiate(@Valid @RequestBody InitiateRequest r, @RequestHeader(value = "Idempotency-Key", required = false) String key) {
        return payments.initiate(r.reference(), r.email(), r.provider(), r.method(), r.phone(), key);
    }

    /** The client only asks "check this booking"; the backend asks the gateway. */
    @PostMapping("/payments/verify")
    public BookingDto verify(@Valid @RequestBody VerifyRequest r) {
        payments.verify(r.reference(), r.email());
        return queries.publicGet(r.reference(), r.email());
    }

    /** Sandbox only: plays the customer approving/declining on the gateway's own page. */
    @PostMapping("/payments/sandbox/{providerRef}/complete")
    public ResponseEntity<Void> sandboxComplete(@PathVariable String providerRef, @RequestParam boolean success) {
        if (!sandbox.configured()) return ResponseEntity.notFound().build();
        sandbox.complete(providerRef, success);
        return ResponseEntity.noContent().build();
    }
}
