package com.dodem.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class AuditServiceTest {
    @Test
    void persistsAndCountsEachAuditedAction() {
        var jdbc = mock(JdbcTemplate.class);
        var meters = new SimpleMeterRegistry();
        var audit = new AuditService(jdbc, meters);
        audit.log(1L, "BOOKING_CREATED", "Booking", 5L, "DD-ABC");
        audit.log(null, "BOOKING_CREATED", "Booking", 6L, "DD-DEF");
        audit.log(2L, "PAYMENT_REFUNDED", "Payment", 9L, null);
        assertThat(meters.counter("dodem.business.events", "action", "BOOKING_CREATED").count()).isEqualTo(2);
        assertThat(meters.counter("dodem.business.events", "action", "PAYMENT_REFUNDED").count()).isEqualTo(1);
        verify(jdbc, org.mockito.Mockito.times(3)).update(any(String.class), any(Object[].class));
    }

    @Test
    void truncatesLongDetailsToTheColumnSize() {
        var jdbc = mock(JdbcTemplate.class);
        var audit = new AuditService(jdbc, new SimpleMeterRegistry());
        audit.log(1L, "X", "E", 1, "a".repeat(900));
        var cap = org.mockito.ArgumentCaptor.forClass(Object[].class);
        verify(jdbc).update(any(String.class), cap.capture());
        assertThat(((String) cap.getValue()[4])).hasSize(500);
    }
}
