package com.dodem.invoices;

import com.dodem.bookings.Booking;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "invoices")
@Getter @Setter
public class Invoice {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, unique = true) private String number;
    @OneToOne(optional = false, fetch = FetchType.LAZY) @JoinColumn(name = "booking_id") private Booking booking;
    @Column(name = "issue_date", nullable = false) private LocalDate issueDate = LocalDate.now();
    @Column(name = "due_date", nullable = false) private LocalDate dueDate = LocalDate.now();
    @Column(nullable = false, precision = 12, scale = 2) private BigDecimal total;
    @Column(name = "created_at", updatable = false) private Instant createdAt = Instant.now();
}
