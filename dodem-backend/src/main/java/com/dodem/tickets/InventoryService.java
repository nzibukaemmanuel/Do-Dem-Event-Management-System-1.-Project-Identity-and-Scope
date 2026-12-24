package com.dodem.tickets;

import com.dodem.bookings.BookingItemRepository;
import com.dodem.bookings.BookingStatus;
import com.dodem.tickets.TicketDtos.TicketTypeDto;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Single source of truth for ticket availability: derived from bookings, never stored. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class InventoryService {
    public record Counts(long sold, long reserved) {
        public long held() { return sold + reserved; }
    }

    private final BookingItemRepository items;

    public Map<Long, Counts> counts(Collection<Long> typeIds) {
        Map<Long, long[]> acc = new HashMap<>();
        if (!typeIds.isEmpty()) {
            for (Object[] r : items.countsByType(typeIds, Instant.now())) {
                long[] a = acc.computeIfAbsent((Long) r[0], k -> new long[2]);
                if (r[1] == BookingStatus.CONFIRMED) a[0] += ((Number) r[2]).longValue();
                else a[1] += ((Number) r[2]).longValue();
            }
        }
        Map<Long, Counts> out = new HashMap<>();
        for (Long id : typeIds) {
            long[] a = acc.getOrDefault(id, new long[2]);
            out.put(id, new Counts(a[0], a[1]));
        }
        return out;
    }

    public long heldForEvent(Long eventId) { return items.heldForEvent(eventId, Instant.now()); }

    public List<TicketTypeDto> dtos(List<TicketType> types) {
        List<Long> ids = types.stream().map(TicketType::getId).toList();
        Map<Long, Counts> counts = counts(ids);
        Map<Long, BigDecimal> revenue = new HashMap<>();
        if (!ids.isEmpty()) for (Object[] r : items.revenueByType(ids)) revenue.put((Long) r[0], (BigDecimal) r[1]);
        Instant now = Instant.now();
        return types.stream().map(t -> {
            Counts c = counts.get(t.getId());
            long available = Math.max(0, t.getTotalQuantity() - c.held());
            return new TicketTypeDto(t.getId(), t.getEvent().getId(), t.getName(), t.getDescription(), t.getPrice(),
                t.getTotalQuantity(), c.sold(), c.reserved(), available, t.getMaxPerBooking(), t.getSalesStartAt(),
                t.getSalesEndAt(), t.isActive(), t.onSale(now) && available > 0,
                revenue.getOrDefault(t.getId(), BigDecimal.ZERO));
        }).toList();
    }
}
