package com.dodem.currency;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.dodem.common.ApiException;
import com.dodem.config.AppProperties;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentMatchers;

class CurrencyServiceTest {
    private final ExchangeRateRepository repo = mock(ExchangeRateRepository.class);
    private final CurrencyService service = new CurrencyService(repo, new AppProperties(null,
        new AppProperties.Booking(Duration.ofMinutes(15), BigDecimal.ZERO, BigDecimal.ZERO, Duration.ofHours(24), "GHS"), null, null, null));

    private ExchangeRate rate(String c, String r) { var x = new ExchangeRate(); x.setCurrency(c); x.setRateToBase(new BigDecimal(r)); return x; }

    @Test void baseCurrencyIsAlwaysOne() {
        assertThat(service.rateToBase("GHS")).isEqualByComparingTo("1");
        assertThat(service.rateToBase("ghs")).isEqualByComparingTo("1");
        assertThat(service.rateToBase(null)).isEqualByComparingTo("1");
    }

    @Test void knownRateIsReturnedAndUnknownIsRefused() {
        when(repo.findById("USD")).thenReturn(Optional.of(rate("USD", "15.5")));
        when(repo.findById("EUR")).thenReturn(Optional.empty());
        assertThat(service.rateToBase("usd")).isEqualByComparingTo("15.5");
        assertThatThrownBy(() -> service.rateToBase("EUR")).isInstanceOf(ApiException.class).hasMessageContaining("No exchange rate");
    }

    @Test void conversionRoundsToCents() {
        assertThat(CurrencyService.toBase(new BigDecimal("10.00"), new BigDecimal("15.33333333"))).isEqualByComparingTo("153.33");
        assertThat(CurrencyService.toBase(new BigDecimal("0.01"), new BigDecimal("0.5"))).isEqualByComparingTo("0.01");
    }

    @Test void effectiveFallsBackToBase() {
        assertThat(service.effective(null)).isEqualTo("GHS");
        assertThat(service.effective(" ")).isEqualTo("GHS");
        assertThat(service.effective("USD")).isEqualTo("USD");
    }

    @Test void normalizeAcceptsRealCodesOnly() {
        assertThat(CurrencyService.normalize(" usd ")).isEqualTo("USD");
        assertThat(CurrencyService.normalize(null)).isNull();
        assertThatThrownBy(() -> CurrencyService.normalize("ZZZ")).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> CurrencyService.normalize("dollars")).isInstanceOf(ApiException.class);
    }

    @Test void settingARateValidatesInput() {
        when(repo.findById(ArgumentMatchers.anyString())).thenReturn(Optional.empty());
        when(repo.save(ArgumentMatchers.any(ExchangeRate.class))).thenAnswer(i -> i.getArgument(0));
        assertThatThrownBy(() -> service.setRate("GHS", BigDecimal.ONE, 1L, null)).hasMessageContaining("base currency");
        assertThatThrownBy(() -> service.setRate("USD", BigDecimal.ZERO, 1L, null)).hasMessageContaining("greater than zero");
        assertThatThrownBy(() -> service.setRate("USD", null, 1L, null)).isInstanceOf(ApiException.class);
        var saved = service.setRate("usd", new BigDecimal("15.123456789"), 7L, null);
        assertThat(saved.getCurrency()).isEqualTo("USD");
        assertThat(saved.getRateToBase()).isEqualByComparingTo("15.12345679");
        assertThat(saved.getUpdatedBy()).isEqualTo(7L);
    }
}
