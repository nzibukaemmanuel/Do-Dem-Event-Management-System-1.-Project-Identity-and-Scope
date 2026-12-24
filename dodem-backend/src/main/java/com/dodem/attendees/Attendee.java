package com.dodem.attendees;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Attendee details captured at checkout, one row per requested ticket (ordered by position). */
@Entity
@Table(name = "booking_attendees")
@Getter @Setter @NoArgsConstructor
public class Attendee {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "booking_id", nullable = false) private Long bookingId;
    @Column(nullable = false) private int position;
    @Column(nullable = false) private String name;
    private String email;

    public Attendee(Long bookingId, int position, String name, String email) {
        this.bookingId = bookingId; this.position = position; this.name = name; this.email = email;
    }
}
