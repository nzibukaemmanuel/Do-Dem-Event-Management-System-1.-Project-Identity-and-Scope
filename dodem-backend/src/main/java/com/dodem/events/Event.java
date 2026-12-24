package com.dodem.events;

import com.dodem.categories.EventCategory;
import com.dodem.users.User;
import com.dodem.venues.Venue;
import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "events")
@Getter @Setter
public class Event {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) @JoinColumn(name = "organizer_id") private User organizer;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) @JoinColumn(name = "category_id") private EventCategory category;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "venue_id") private Venue venue;
    @Column(nullable = false) private String title;
    @Column(columnDefinition = "text") private String description;
    @Column(name = "banner_url") private String bannerUrl;
    private String location;
    @Column(nullable = false, length = 64) private String timezone = "UTC";
    @Column(length = 3) private String currency;   // null = platform base currency
    @Column(name = "start_at", nullable = false) private Instant startAt;
    @Column(name = "end_at", nullable = false) private Instant endAt;
    @Column(nullable = false) private int capacity;
    @Column(name = "sales_start_at") private Instant salesStartAt;
    @Column(name = "sales_end_at") private Instant salesEndAt;
    @Column(name = "cancellation_policy", columnDefinition = "text") private String cancellationPolicy;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private EventStatus status = EventStatus.DRAFT;
    private boolean featured;
    @Column(name = "created_at", updatable = false) private Instant createdAt = Instant.now();
    @Column(name = "updated_at") private Instant updatedAt = Instant.now();

    @PreUpdate void touch() { updatedAt = Instant.now(); }

    /** DRAFT, CANCELLED, or (for published events) UPCOMING / ONGOING / COMPLETED. */
    public String lifecycle() {
        if (status != EventStatus.PUBLISHED) return status.name();
        Instant now = Instant.now();
        if (now.isBefore(startAt)) return "UPCOMING";
        if (now.isBefore(endAt)) return "ONGOING";
        return "COMPLETED";
    }

    public boolean salesOpen(Instant now) {
        return status == EventStatus.PUBLISHED && now.isBefore(endAt)
            && (salesStartAt == null || !now.isBefore(salesStartAt))
            && (salesEndAt == null || now.isBefore(salesEndAt));
    }
}
