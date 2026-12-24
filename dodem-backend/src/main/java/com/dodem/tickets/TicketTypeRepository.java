package com.dodem.tickets;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TicketTypeRepository extends JpaRepository<TicketType, Long> {
    List<TicketType> findByEventIdOrderByPriceAsc(Long eventId);
    boolean existsByEventIdAndNameIgnoreCase(Long eventId, String name);

    /** Row locks, ordered by id so concurrent bookings cannot deadlock. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from TicketType t where t.id in :ids order by t.id")
    List<TicketType> lockAllById(@Param("ids") Collection<Long> ids);

    @Query("select coalesce(sum(t.totalQuantity),0) from TicketType t where t.event.id = :eventId")
    long totalQuantityForEvent(@Param("eventId") Long eventId);

    @Query("select t.event.id, min(t.price) from TicketType t where t.event.id in :ids and t.active = true group by t.event.id")
    List<Object[]> minPrices(@Param("ids") Collection<Long> ids);
}
