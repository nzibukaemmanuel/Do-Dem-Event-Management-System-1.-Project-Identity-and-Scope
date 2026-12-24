package com.dodem.tickets;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TicketRepository extends JpaRepository<Ticket, Long>, JpaSpecificationExecutor<Ticket> {
    List<Ticket> findByBookingIdOrderByIdAsc(Long bookingId);
    Optional<Ticket> findByCode(String code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Ticket t where t.code = :code")
    Optional<Ticket> findByCodeForUpdate(@Param("code") String code);

    long countByEventIdAndStatusNot(Long eventId, TicketStatus status);
    long countByEventIdAndStatus(Long eventId, TicketStatus status);
    boolean existsByBookingUserIdAndEventIdAndStatus(Long userId, Long eventId, TicketStatus status);
}
