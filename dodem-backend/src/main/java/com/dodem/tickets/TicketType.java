package com.dodem.tickets;

import com.dodem.events.Event;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "ticket_types")
@Getter @Setter
public class TicketType {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) @JoinColumn(name = "event_id") private Event event;
    @Column(nullable = false) private String name;
    private String description;
    @Column(nullable = false, precision = 12, scale = 2) private BigDecimal price;
    @Column(name = "total_quantity", nullable = false) private int totalQuantity;
    @Column(name = "max_per_booking", nullable = false) private int maxPerBooking = 10;
    @Column(name = "sales_start_at") private Instant salesStartAt;
    @Column(name = "sales_end_at") private Instant salesEndAt;
    private boolean active = true;
    private long version;
    @Column(name = "created_at", updatable = false) private Instant createdAt = Instant.now();

    public boolean onSale(Instant now) {
        return active && event.salesOpen(now)
            && (salesStartAt == null || !now.isBefore(salesStartAt))
            && (salesEndAt == null || now.isBefore(salesEndAt));
    }
}
