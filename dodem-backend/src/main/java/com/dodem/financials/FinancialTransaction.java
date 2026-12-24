package com.dodem.financials;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "financial_transactions")
@Getter @Setter
public class FinancialTransaction {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "event_id") private Long eventId;
    @Column(name = "payment_id") private Long paymentId;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private TxType type;
    @Column(nullable = false, precision = 12, scale = 2) private BigDecimal amount;
    private String description;
    @Column(name = "occurred_at", nullable = false) private Instant occurredAt = Instant.now();
}
