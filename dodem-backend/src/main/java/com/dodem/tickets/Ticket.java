package com.dodem.tickets;

import com.dodem.bookings.Booking;
import com.dodem.events.Event;
import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "tickets")
@Getter @Setter
public class Ticket {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, unique = true) private String code;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) @JoinColumn(name = "booking_id") private Booking booking;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) @JoinColumn(name = "event_id") private Event event;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) @JoinColumn(name = "ticket_type_id") private TicketType ticketType;
    @Column(name = "attendee_name", nullable = false) private String attendeeName;
    @Column(name = "attendee_email") private String attendeeEmail;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private TicketStatus status = TicketStatus.VALID;
    @Column(name = "created_at", updatable = false) private Instant createdAt = Instant.now();
}
