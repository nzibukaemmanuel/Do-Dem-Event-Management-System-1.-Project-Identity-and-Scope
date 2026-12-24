package com.dodem.events;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EventStaffRepository extends JpaRepository<EventStaff, EventStaff.Key> {
    List<EventStaff> findByEventId(Long eventId);
    List<EventStaff> findByUserId(Long userId);
    boolean existsByEventIdAndUserId(Long eventId, Long userId);
}
