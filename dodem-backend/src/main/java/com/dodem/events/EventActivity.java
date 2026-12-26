package com.dodem.events;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "event_activities")
@Getter @Setter
public class EventActivity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "event_id", nullable = false) private Long eventId;
    @Column(nullable = false) private String title;
    private String description;
    @Column(name = "starts_at", nullable = false) private Instant startsAt;
    @Column(name = "ends_at") private Instant endsAt;
    @ElementCollection
    @CollectionTable(name = "activity_staff", joinColumns = @JoinColumn(name = "activity_id"))
    @Column(name = "user_id", nullable = false)
    private java.util.Set<Long> staffIds = new java.util.HashSet<>();
}
