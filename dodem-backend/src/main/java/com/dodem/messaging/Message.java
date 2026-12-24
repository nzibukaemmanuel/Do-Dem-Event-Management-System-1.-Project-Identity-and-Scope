package com.dodem.messaging;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "messages")
@Getter @Setter
public class Message {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "recipient_id", nullable = false) private Long recipientId;
    @Column(name = "sender_name", nullable = false) private String senderName;
    @Column(nullable = false) private String subject;
    @Column(nullable = false, columnDefinition = "text") private String body;
    @Column(name = "read", nullable = false) private boolean read;
    @Column(name = "created_at", updatable = false) private Instant createdAt = Instant.now();
}
