package com.dodem.events;

import com.dodem.tickets.TicketDtos.TicketTypeDto;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class EventDtos {
    private EventDtos() {}

    public record EventRequest(@NotBlank @Size(max = 200) String title,
                               @Size(max = 10000) String description,
                               @NotNull Long categoryId, Long venueId,
                               @Size(max = 255) String location,
                               @NotNull Instant startAt, @NotNull Instant endAt,
                               @Positive @Max(1_000_000) int capacity,
                               Instant salesStartAt, Instant salesEndAt,
                               @Size(max = 5000) String cancellationPolicy,
                               @Size(max = 500) String bannerUrl, Boolean featured,
                               @Size(max = 64) String timezone, @Size(max = 3) String currency) {}

    public record EventDto(Long id, String title, String description, String bannerUrl,
                           Long categoryId, String categoryName, Long venueId, String venueName, String location,
                           Instant startAt, Instant endAt, int capacity, Instant salesStartAt, Instant salesEndAt,
                           String cancellationPolicy, EventStatus status, String lifecycle, boolean featured,
                           Long organizerId, String organizerName,
                           long ticketsSold, long ticketsAvailable, BigDecimal minPrice, boolean salesOpen,
                           List<TicketTypeDto> ticketTypes, List<String> images, String timezone, String currency) {}

    public record StaffRequest(@NotBlank @Email String email, @Size(max = 150) String fullName,
                               @Size(min = 8, max = 72) String password) {}
    public record StaffDto(Long userId, String email, String fullName) {}
    public record FeaturedRequest(boolean featured) {}

    public record ActivityRequest(@NotBlank @Size(max = 200) String title, @Size(max = 500) String description,
                                  @NotNull Instant startsAt, Instant endsAt,
                                  java.util.Set<Long> staffIds) {}   // null = leave assignments as they are
    public record ActivityDto(Long id, Long eventId, String title, String description, Instant startsAt, Instant endsAt,
                              java.util.List<StaffDto> team) {}
}
