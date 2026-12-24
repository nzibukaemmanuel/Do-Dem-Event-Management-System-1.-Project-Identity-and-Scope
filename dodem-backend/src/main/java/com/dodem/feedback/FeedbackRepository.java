package com.dodem.feedback;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface FeedbackRepository extends JpaRepository<Feedback, Long>, JpaSpecificationExecutor<Feedback> {
    boolean existsByEventIdAndUserId(Long eventId, Long userId);
    List<Feedback> findByUserIdOrderByIdDesc(Long userId);
    List<Feedback> findByEventIdOrderByIdDesc(Long eventId);
}
