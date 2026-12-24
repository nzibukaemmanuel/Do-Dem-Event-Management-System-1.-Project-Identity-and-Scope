package com.dodem.financials;

import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FinancialTransactionRepository extends JpaRepository<FinancialTransaction, Long>, JpaSpecificationExecutor<FinancialTransaction> {
    @Query("select t from FinancialTransaction t where t.occurredAt >= :from and t.occurredAt < :to "
        + "and t.eventId in (select e.id from com.dodem.events.Event e where e.organizer.id = :organizerId)")
    List<FinancialTransaction> inRangeForOrganizer(@Param("organizerId") Long organizerId, @Param("from") Instant from, @Param("to") Instant to);

    @Query("select t from FinancialTransaction t where t.occurredAt >= :from and t.occurredAt < :to")
    List<FinancialTransaction> inRangeAll(@Param("from") Instant from, @Param("to") Instant to);
}
