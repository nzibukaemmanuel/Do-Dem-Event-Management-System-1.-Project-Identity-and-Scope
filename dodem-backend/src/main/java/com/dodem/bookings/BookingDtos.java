package com.dodem.bookings;

import com.dodem.payments.PaymentStatus;
import com.dodem.tickets.TicketDtos.TicketDto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class BookingDtos {
    private BookingDtos() {}

    public record CheckoutItem(@NotNull Long ticketTypeId, @Min(1) @Max(100) int quantity) {}
    public record AttendeeInput(@NotBlank @Size(max = 150) String name, @Email @Size(max = 255) String email) {}
    public record CheckoutRequest(@NotNull Long eventId, @NotEmpty @Valid List<CheckoutItem> items,
                                  @NotBlank @Size(max = 150) String customerName,
                                  @NotBlank @Email @Size(max = 255) String customerEmail,
                                  @Size(max = 30) String customerPhone, @Valid List<AttendeeInput> attendees) {}

    public record BookingItemDto(Long ticketTypeId, String ticketTypeName, int quantity, BigDecimal unitPrice, BigDecimal lineTotal) {}

    public record BookingDto(Long id, String reference, Long eventId, String eventTitle, Instant eventStart, Instant eventEnd,
                             String eventLocation, String eventBanner, String customerName, String customerEmail, String customerPhone,
                             List<BookingItemDto> items, int ticketCount, BigDecimal subtotal, BigDecimal fees, BigDecimal totalAmount,
                             String currency, BookingStatus status, PaymentStatus paymentStatus, BigDecimal refundedAmount,
                             Instant expiresAt, Instant createdAt, String cancelReason, boolean cancellable,
                             String cancellationPolicy, List<TicketDto> tickets) {}

    public record RefundRequest(@DecimalMin("0.01") BigDecimal amount, @Size(max = 255) String reason) {}
    public record CancelRequest(@Size(max = 255) String reason) {}
}
