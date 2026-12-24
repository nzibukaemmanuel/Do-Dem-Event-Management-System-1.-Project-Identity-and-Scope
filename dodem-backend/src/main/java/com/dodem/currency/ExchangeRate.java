package com.dodem.currency;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "exchange_rates")
@Getter @Setter
public class ExchangeRate {
    @Id @Column(length = 3) private String currency;
    @Column(name = "rate_to_base", nullable = false, precision = 18, scale = 8) private BigDecimal rateToBase;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt = Instant.now();
    @Column(name = "updated_by") private Long updatedBy;
    @Column(name = "auto_update", nullable = false) private boolean autoUpdate;
    @Column(nullable = false, length = 10) private String source = "MANUAL";
}
