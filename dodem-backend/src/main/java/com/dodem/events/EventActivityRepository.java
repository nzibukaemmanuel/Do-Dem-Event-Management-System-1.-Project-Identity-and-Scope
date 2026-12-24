package com.dodem.events;

import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EventActivityRepository extends JpaRepository<EventActivity, Long> {
    List<EventActivity> findByEventIdOrderByStartsAtAsc(Long eventId);
    List<EventActivity> findByEventIdInAndStartsAtBetween(java.util.Collection<Long> ids, Instant from, Instant to);
}
