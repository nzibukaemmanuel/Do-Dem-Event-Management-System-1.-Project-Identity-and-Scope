package com.dodem.bookings;

import com.dodem.events.Event;
import com.dodem.payments.PaymentStatus;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "bookings")
@Getter @Setter
public class Booking {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, unique = true) private String reference;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) @JoinColumn(name = "event_id") private Event event;
    @Column(name = "user_id") private Long userId;
    @Column(name = "customer_name", nullable = false) private String customerName;
    @Column(name = "customer_email", nullable = false) private String customerEmail;
    @Column(name = "customer_phone") private String customerPhone;
    @Column(nullable = false, precision = 12, scale = 2) private BigDecimal subtotal;
    @Column(nullable = false, precision = 12, scale = 2) private BigDecimal fees = BigDecimal.ZERO;
    @Column(name = "total_amount", nullable = false, precision = 12, scale = 2) private BigDecimal totalAmount;
    @Column(nullable = false) private String currency;
    @Column(name = "exchange_rate", nullable = false, precision = 18, scale = 8) private java.math.BigDecimal exchangeRate = java.math.BigDecimal.ONE;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private BookingStatus status = BookingStatus.PENDING;
    @Enumerated(EnumType.STRING) @Column(name = "payment_status", nullable = false) private PaymentStatus paymentStatus = PaymentStatus.PENDING;
    @Column(name = "expires_at") private Instant expiresAt;
    @Column(name = "cancel_reason") private String cancelReason;
    @Column(name = "created_at", updatable = false) private Instant createdAt = Instant.now();
    @Column(name = "updated_at") private Instant updatedAt = Instant.now();
    @OneToMany(mappedBy = "booking", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<BookingItem> items = new ArrayList<>();

    @PreUpdate void touch() { updatedAt = Instant.now(); }

    public int ticketCount() { return items.stream().mapToInt(BookingItem::getQuantity).sum(); }
}
