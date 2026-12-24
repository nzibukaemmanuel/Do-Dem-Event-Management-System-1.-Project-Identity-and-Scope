package com.dodem.events;

import com.dodem.bookings.BookingItemRepository;
import com.dodem.events.EventDtos.EventDto;
import com.dodem.gallery.GalleryImageRepository;
import com.dodem.tickets.*;
import com.dodem.tickets.TicketDtos.TicketTypeDto;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class EventMapper {
    private final BookingItemRepository items;
    private final TicketTypeRepository ticketTypes;
    private final InventoryService inventory;
    private final GalleryImageRepository gallery;
    private final com.dodem.currency.CurrencyService currencies;

    public List<EventDto> list(List<Event> events) {
        if (events.isEmpty()) return List.of();
        List<Long> ids = events.stream().map(Event::getId).toList();
        Map<Long, Long> sold = new HashMap<>();
        for (Object[] r : items.soldByEvent(ids)) sold.put((Long) r[0], ((Number) r[1]).longValue());
        Map<Long, BigDecimal> min = new HashMap<>();
        for (Object[] r : ticketTypes.minPrices(ids)) min.put((Long) r[0], (BigDecimal) r[1]);
        return events.stream().map(e -> build(e, sold.getOrDefault(e.getId(), 0L), min.get(e.getId()), null, null)).toList();
    }

    public EventDto detail(Event e) {
        List<TicketTypeDto> types = inventory.dtos(ticketTypes.findByEventIdOrderByPriceAsc(e.getId()));
        long sold = types.stream().mapToLong(TicketTypeDto::sold).sum();
        BigDecimal min = types.stream().filter(TicketTypeDto::active).map(TicketTypeDto::price).min(Comparator.naturalOrder()).orElse(null);
        List<String> images = gallery.findByEventIdOrderByIdDesc(e.getId()).stream().map(g -> g.getUrl()).toList();
        return build(e, sold, min, types, images);
    }

    private EventDto build(Event e, long sold, BigDecimal min, List<TicketTypeDto> types, List<String> images) {
        Instant now = Instant.now();
        return new EventDto(e.getId(), e.getTitle(), e.getDescription(), e.getBannerUrl(),
            e.getCategory().getId(), e.getCategory().getName(),
            e.getVenue() == null ? null : e.getVenue().getId(), e.getVenue() == null ? null : e.getVenue().getName(),
            e.getLocation(), e.getStartAt(), e.getEndAt(), e.getCapacity(), e.getSalesStartAt(), e.getSalesEndAt(),
            e.getCancellationPolicy(), e.getStatus(), e.lifecycle(), e.isFeatured(),
            e.getOrganizer().getId(), e.getOrganizer().getFullName(),
            sold, Math.max(0, e.getCapacity() - sold), min, e.salesOpen(now), types, images, e.getTimezone(), currencies.effective(e.getCurrency()));
    }
}
