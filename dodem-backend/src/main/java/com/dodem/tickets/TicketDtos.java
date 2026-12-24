package com.dodem.tickets;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;

public final class TicketDtos {
    private TicketDtos() {}

    public record TicketTypeRequest(@NotBlank @Size(max = 100) String name, @Size(max = 500) String description,
                                    @NotNull @DecimalMin("0.00") @Digits(integer = 10, fraction = 2) BigDecimal price,
                                    @Positive int totalQuantity, @Positive @Max(100) int maxPerBooking,
                                    Instant salesStartAt, Instant salesEndAt, Boolean active) {}

    public record TicketTypeDto(Long id, Long eventId, String name, String description, BigDecimal price,
                                int totalQuantity, long sold, long reserved, long available, int maxPerBooking,
                                Instant salesStartAt, Instant salesEndAt, boolean active, boolean onSale,
                                BigDecimal revenue) {}

    public record TicketDto(Long id, String code, String attendeeName, String attendeeEmail, TicketStatus status,
                            Long ticketTypeId, String ticketTypeName, Long eventId, String eventTitle,
                            Instant eventStart, String location, String bookingReference) {}
}
