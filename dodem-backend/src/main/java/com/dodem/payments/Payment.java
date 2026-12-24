package com.dodem.payments;

import com.dodem.bookings.Booking;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "payments")
@Getter @Setter
public class Payment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) @JoinColumn(name = "booking_id") private Booking booking;
    @Column(nullable = false) private String provider;
    private String method;
    @Column(name = "provider_ref") private String providerRef;
    @Column(name = "idempotency_key", nullable = false, unique = true) private String idempotencyKey;
    @Column(nullable = false, precision = 12, scale = 2) private BigDecimal amount;
    @Column(name = "refunded_amount", nullable = false, precision = 12, scale = 2) private BigDecimal refundedAmount = BigDecimal.ZERO;
    @Column(nullable = false) private String currency;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private PaymentStatus status = PaymentStatus.PENDING;
    @Column(name = "verified_at") private Instant verifiedAt;
    @Column(name = "created_at", updatable = false) private Instant createdAt = Instant.now();
    @Column(name = "updated_at") private Instant updatedAt = Instant.now();

    @PreUpdate void touch() { updatedAt = Instant.now(); }
}
