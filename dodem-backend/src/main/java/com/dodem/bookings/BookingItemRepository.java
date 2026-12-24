package com.dodem.bookings;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BookingItemRepository extends JpaRepository<BookingItem, Long> {
    String HELD = "(i.booking.status = com.dodem.bookings.BookingStatus.CONFIRMED or "
        + "(i.booking.status = com.dodem.bookings.BookingStatus.PENDING and i.booking.expiresAt > :now))";

    /** rows of [ticketTypeId, status, quantity] for tickets that are sold or still held by a live reservation. */
    @Query("select i.ticketType.id, i.booking.status, coalesce(sum(i.quantity),0) from BookingItem i "
        + "where i.ticketType.id in :ids and " + HELD + " group by i.ticketType.id, i.booking.status")
    List<Object[]> countsByType(@Param("ids") Collection<Long> ids, @Param("now") Instant now);

    @Query("select coalesce(sum(i.quantity),0) from BookingItem i where i.booking.event.id = :eventId and " + HELD)
    long heldForEvent(@Param("eventId") Long eventId, @Param("now") Instant now);

    @Query("select i.booking.event.id, coalesce(sum(i.quantity),0) from BookingItem i "
        + "where i.booking.event.id in :ids and i.booking.status = com.dodem.bookings.BookingStatus.CONFIRMED "
        + "group by i.booking.event.id")
    List<Object[]> soldByEvent(@Param("ids") Collection<Long> ids);

    @Query("select i.ticketType.id, coalesce(sum(i.quantity * i.unitPrice),0) from BookingItem i "
        + "where i.ticketType.id in :ids and i.booking.status = com.dodem.bookings.BookingStatus.CONFIRMED "
        + "group by i.ticketType.id")
    List<Object[]> revenueByType(@Param("ids") Collection<Long> ids);
}
