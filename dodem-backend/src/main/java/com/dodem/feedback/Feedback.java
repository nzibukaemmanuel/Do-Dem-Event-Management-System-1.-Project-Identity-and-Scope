package com.dodem.feedback;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "feedback")
@Getter @Setter
public class Feedback {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "event_id", nullable = false) private Long eventId;
    @Column(name = "user_id", nullable = false) private Long userId;
    @Column(nullable = false) private short rating;
    @Column(columnDefinition = "text") private String comment;
    @Column(columnDefinition = "text") private String response;
    @Column(name = "created_at", updatable = false) private Instant createdAt = Instant.now();
}
