package com.dodem.checkin;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "check_ins")
@Getter @Setter
public class CheckIn {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "ticket_id", nullable = false, unique = true) private Long ticketId;
    @Column(name = "event_id", nullable = false) private Long eventId;
    @Column(name = "staff_id", nullable = false) private Long staffId;
    @Column(name = "checked_at", nullable = false) private Instant checkedAt = Instant.now();
}
