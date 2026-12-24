package com.dodem.bookings;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class FixedFeeTest {
    private BookingService service(String fee) {
        BookingService s = new BookingService(null, null, null, null, null, null, null, null, null, null, null, null);
        ReflectionTestUtils.setField(s, "fixedFee", new BigDecimal(fee));
        return s;
    }

    @Test void feeIsStatedInBaseCurrencyAndConvertedAtTheFrozenRate() {
        assertThat(service("3").fixedFeeFor(new BigDecimal("50"), BigDecimal.ONE)).isEqualByComparingTo("3.00");
        assertThat(service("3").fixedFeeFor(new BigDecimal("50"), new BigDecimal("2"))).isEqualByComparingTo("1.50");   // 1 EUR = 2 base
        assertThat(service("3").fixedFeeFor(new BigDecimal("50"), new BigDecimal("0.0125"))).isEqualByComparingTo("240.00");
    }
    @Test void freeOrdersAndZeroFeeCarryNoFee() {
        assertThat(service("3").fixedFeeFor(BigDecimal.ZERO, BigDecimal.ONE)).isEqualByComparingTo("0");
        assertThat(service("0").fixedFeeFor(new BigDecimal("50"), BigDecimal.ONE)).isEqualByComparingTo("0");
    }
}
