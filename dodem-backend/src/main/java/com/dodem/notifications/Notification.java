package com.dodem.notifications;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "notifications")
@Getter @Setter
public class Notification {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "user_id", nullable = false) private Long userId;
    @Column(nullable = false) private String type;
    @Column(nullable = false) private String title;
    private String body;
    @Column(name = "read", nullable = false) private boolean read;
    @Column(name = "created_at", updatable = false) private Instant createdAt = Instant.now();
}
