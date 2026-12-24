package com.dodem.payments;

import com.dodem.bookings.*;
import com.dodem.common.ApiException;
import com.dodem.common.AuditService;
import com.dodem.config.AppProperties;
import com.dodem.financials.FinancialService;
import com.dodem.financials.TxType;
import com.dodem.notifications.NotificationService;
import com.dodem.payments.provider.PaymentProvider;
import com.dodem.payments.provider.PaymentProviders;
import com.dodem.tickets.TicketService;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.util.HexFormat;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class PaymentService {
    private final PaymentRepository payments;
    private final BookingRepository bookings;
    private final BookingService bookingService;
    private final PaymentProviders providers;
    private final FinancialService financials;
    private final TicketService tickets;
    private final NotificationService notifications;
    private final AuditService audit;
    private final AppProperties props;

    /** Result returned to the checkout page. */
    public record Initiated(Long paymentId, String provider, String providerRef, String instructions, String redirectUrl,
                            PaymentStatus status, BigDecimal amount, String currency) {}

    /** Starts (or resumes) a payment. Idempotent per booking+provider while a payment is still pending. */
    public Initiated initiate(String reference, String email, String providerId, String method, String phone, String idempotencyKey) {
        Booking b = lookup(reference, email);
        b = bookings.findByIdForUpdate(b.getId()).orElseThrow();
        if (b.getTotalAmount().signum() == 0) throw ApiException.badRequest("This booking is free and needs no payment");
        if (b.getStatus() != BookingStatus.PENDING) throw ApiException.conflict("This booking can no longer be paid (" + b.getStatus() + ")");
        if (b.getExpiresAt() != null && b.getExpiresAt().isBefore(Instant.now())) throw ApiException.conflict("The reservation has expired; please start again");
        String pid = providerId == null || providerId.isBlank() ? props.payments().defaultProvider() : providerId;
        PaymentProvider provider = providers.get(pid);

        if (idempotencyKey != null) {
            var replay = payments.findByIdempotencyKey(idempotencyKey);
            if (replay.isPresent() && replay.get().getBooking().getId().equals(b.getId())) return toInitiated(replay.get(), null);
        }
        var pending = payments.findFirstByBookingIdAndProviderAndStatusOrderByIdDesc(b.getId(), pid, PaymentStatus.PENDING);
        if (pending.isPresent()) return toInitiated(pending.get(), null);

        PaymentProvider.Initiation init = provider.initiate(b.getReference(), b.getTotalAmount(), b.getCurrency(), method,
            phone != null ? phone : b.getCustomerPhone());
        Payment p = new Payment();
        p.setBooking(b); p.setProvider(pid); p.setMethod(method); p.setProviderRef(init.providerRef());
        p.setIdempotencyKey(idempotencyKey != null ? idempotencyKey : "pay-" + UUID.randomUUID());
        p.setAmount(b.getTotalAmount()); p.setCurrency(b.getCurrency());
        payments.save(p);
        audit.log(null, "PAYMENT_INITIATED", "Payment", p.getId(), b.getReference() + " via " + pid);
        return toInitiated(p, init);
    }

    /** Asks the gateway for the authoritative state of the latest pending payment and applies it. */
    public Booking verify(String reference, String email) {
        Booking b = lookup(reference, email);
        payments.findFirstByBookingIdAndStatusOrderByIdDesc(b.getId(), PaymentStatus.PENDING)
            .ifPresent(p -> verifyPayment(p.getId()));
        return bookings.findById(b.getId()).orElseThrow();
    }

    public void verifyPayment(Long paymentId) {
        // lock order is always booking -> payment (same as cancellation), so the two can never deadlock
        Payment peek = payments.findById(paymentId).orElseThrow(() -> ApiException.notFound("Payment"));
        bookings.findByIdForUpdate(peek.getBooking().getId());
        Payment p = payments.findByIdForUpdate(paymentId).orElseThrow(() -> ApiException.notFound("Payment"));
        if (p.getStatus() != PaymentStatus.PENDING) return;
        PaymentProvider.Verification v = providers.lookup(p.getProvider()).verify(p.getProviderRef());
        apply(p, v);
    }

    /** Webhook entry: authenticated by HMAC, then re-verified with the gateway. The body status is never trusted. */
    public void webhook(String providerId, String providerRef, String status, String amount, String signature) {
        String secret = props.payments().webhookSecret();
        if (secret == null || secret.isBlank()) throw ApiException.unavailable("Webhooks are not configured");
        String expected = hmac(secret, providerRef + "|" + status + "|" + amount);
        if (signature == null || !MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), signature.getBytes(StandardCharsets.UTF_8))) {
            audit.log(null, "WEBHOOK_REJECTED", "Payment", providerRef, "bad signature from " + providerId);
            throw new ApiException(org.springframework.http.HttpStatus.UNAUTHORIZED, "Invalid signature");
        }
        Payment p = payments.findByProviderAndProviderRef(providerId, providerRef).orElseThrow(() -> ApiException.notFound("Payment"));
        verifyPayment(p.getId());
    }

    private void apply(Payment p, PaymentProvider.Verification v) {
        if (v.status() == PaymentStatus.PENDING) return;
        Booking b = bookings.findByIdForUpdate(p.getBooking().getId()).orElseThrow();
        if (v.status() == PaymentStatus.FAILED) {
            p.setStatus(PaymentStatus.FAILED);
            if (b.getStatus() == BookingStatus.PENDING) b.setPaymentStatus(PaymentStatus.FAILED);
            audit.log(null, "PAYMENT_FAILED", "Payment", p.getId(), b.getReference());
            notifications.notify(b.getUserId(), b.getCustomerEmail(), null, "PAYMENT_FAILED", "Payment failed",
                "Your payment for booking " + b.getReference() + " did not go through. You can try again while the reservation is held.");
            return;
        }
        if (v.status() != PaymentStatus.SUCCESSFUL) return;
        if (v.amount() != null && v.amount().compareTo(p.getAmount()) != 0) {
            p.setStatus(PaymentStatus.FAILED);
            audit.log(null, "PAYMENT_AMOUNT_MISMATCH", "Payment", p.getId(), "expected " + p.getAmount() + " got " + v.amount());
            return;
        }
        p.setStatus(PaymentStatus.SUCCESSFUL);
        p.setVerifiedAt(Instant.now());
        financials.record(TxType.REVENUE, b.getEvent().getId(), p, p.getAmount(), "Booking " + b.getReference());
        b.setPaymentStatus(PaymentStatus.SUCCESSFUL);
        boolean ok = switch (b.getStatus()) {
            case CONFIRMED -> true;
            case PENDING -> { bookingService.confirm(b); yield true; }
            case EXPIRED -> bookingService.reinstateAndConfirm(b);
            default -> false;
        };
        audit.log(null, "PAYMENT_VERIFIED", "Payment", p.getId(), b.getReference() + " confirmed=" + ok);
        if (!ok) { // paid, but the seats are gone: give the money back automatically
            refundPayment(p, b, p.getAmount(), "Reservation expired and tickets are no longer available", null);
            notifications.notify(b.getUserId(), b.getCustomerEmail(), null, "REFUND", "Payment refunded",
                "Your reservation " + b.getReference() + " had expired and the tickets sold out, so your payment was refunded.");
        } else {
            notifications.notify(b.getUserId(), b.getCustomerEmail(), b.getCustomerPhone(), "PAYMENT_CONFIRMED", "Payment received",
                "We received " + p.getCurrency() + " " + p.getAmount() + " for booking " + b.getReference() + ".");
        }
    }

    /** Refunds all (amount == null) or part of the paid amount of a booking. */
    public void refund(Booking b, BigDecimal amount, String reason, Long actorId) {
        Payment p = payments.findByBookingIdOrderByIdDesc(b.getId()).stream()
            .filter(x -> x.getStatus() == PaymentStatus.SUCCESSFUL || x.getStatus() == PaymentStatus.PARTIALLY_REFUNDED).findFirst()
            .orElseThrow(() -> ApiException.conflict("This booking has no verified payment to refund"));
        p = payments.findByIdForUpdate(p.getId()).orElseThrow();
        BigDecimal remaining = p.getAmount().subtract(p.getRefundedAmount());
        BigDecimal amt = amount == null ? remaining : amount;
        if (amt.signum() <= 0 || amt.compareTo(remaining) > 0) throw ApiException.badRequest("Refund amount must be between 0.01 and " + remaining);
        refundPayment(p, b, amt, reason, actorId);
    }

    private void refundPayment(Payment p, Booking b, BigDecimal amt, String reason, Long actorId) {
        providers.lookup(p.getProvider()).refund(p.getProviderRef(), amt);
        p.setRefundedAmount(p.getRefundedAmount().add(amt));
        boolean full = p.getRefundedAmount().compareTo(p.getAmount()) == 0;
        p.setStatus(full ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED);
        b.setPaymentStatus(p.getStatus());
        financials.record(TxType.REFUND, b.getEvent().getId(), p, amt, "Refund " + b.getReference() + (reason == null ? "" : ": " + reason));
        if (full) {
            b.setStatus(BookingStatus.REFUNDED);
            if (b.getCancelReason() == null) b.setCancelReason(reason);
            tickets.cancelFor(b);
        }
        audit.log(actorId, "PAYMENT_REFUNDED", "Payment", p.getId(), b.getReference() + " amount=" + amt);
        notifications.notify(b.getUserId(), b.getCustomerEmail(), null, "REFUND", "Refund processed",
            "A refund of " + p.getCurrency() + " " + amt + " for booking " + b.getReference() + " has been processed.");
    }

    private Booking lookup(String reference, String email) {
        Booking b = bookings.findByReference(reference == null ? "" : reference.trim().toUpperCase()).orElseThrow(() -> ApiException.notFound("Booking"));
        if (email == null || !b.getCustomerEmail().equalsIgnoreCase(email.trim())) throw ApiException.notFound("Booking");
        return b;
    }

    private Initiated toInitiated(Payment p, PaymentProvider.Initiation init) {
        String instr = init != null ? init.instructions() : p.getProvider().equals("sandbox") ? "Test mode: approve or decline this payment to simulate the gateway." : null;
        return new Initiated(p.getId(), p.getProvider(), p.getProviderRef(), instr, init == null ? null : init.redirectUrl(),
            p.getStatus(), p.getAmount(), p.getCurrency());
    }

    static String hmac(String secret, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
}
