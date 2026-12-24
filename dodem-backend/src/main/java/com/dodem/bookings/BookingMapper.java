package com.dodem.bookings;

import com.dodem.bookings.BookingDtos.*;
import com.dodem.config.AppProperties;
import com.dodem.payments.Payment;
import com.dodem.payments.PaymentRepository;
import com.dodem.tickets.TicketService;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class BookingMapper {
    private final PaymentRepository payments;
    private final TicketService tickets;
    private final AppProperties props;

    public BookingDto dto(Booking b, boolean withTickets) {
        List<BookingItemDto> items = b.getItems().stream().map(i -> new BookingItemDto(i.getTicketType().getId(), i.getTicketType().getName(),
            i.getQuantity(), i.getUnitPrice(), i.getUnitPrice().multiply(BigDecimal.valueOf(i.getQuantity())))).toList();
        BigDecimal refunded = payments.findByBookingIdOrderByIdDesc(b.getId()).stream().map(Payment::getRefundedAmount)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
        var e = b.getEvent();
        boolean cancellable = b.getStatus() == BookingStatus.CONFIRMED
            && Instant.now().isBefore(e.getStartAt().minus(props.booking().cancellationCutoff()));
        return new BookingDto(b.getId(), b.getReference(), e.getId(), e.getTitle(), e.getStartAt(), e.getEndAt(), e.getLocation(),
            e.getBannerUrl(), b.getCustomerName(), b.getCustomerEmail(), b.getCustomerPhone(), items, b.ticketCount(), b.getSubtotal(),
            b.getFees(), b.getTotalAmount(), b.getCurrency(), b.getStatus(), b.getPaymentStatus(), refunded, b.getExpiresAt(),
            b.getCreatedAt(), b.getCancelReason(), cancellable, e.getCancellationPolicy(),
            withTickets && b.getStatus() != BookingStatus.PENDING ? tickets.forBooking(b.getId()) : List.of());
    }
}
