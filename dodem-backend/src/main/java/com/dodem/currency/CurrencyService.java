package com.dodem.currency;

import com.dodem.common.ApiException;
import com.dodem.config.AppProperties;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Currency;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Base currency, supported currencies and conversion. Rates are admin-maintained, never fetched implicitly. */
@Service
@RequiredArgsConstructor
public class CurrencyService {
    private final ExchangeRateRepository rates;
    private final AppProperties props;

    public String base() { return props.booking().currency(); }

    /** ISO-4217 code, upper-cased; rejects anything that is not a real currency. */
    public static String normalize(String code) {
        if (code == null || code.isBlank()) return null;
        String c = code.trim().toUpperCase();
        try { Currency.getInstance(c); } catch (IllegalArgumentException e) { throw ApiException.badRequest("Unknown currency: " + code); }
        return c;
    }

    /** The currency an event sells in: its own, or the base when unset. */
    public String effective(String eventCurrency) { return eventCurrency == null || eventCurrency.isBlank() ? base() : eventCurrency; }

    /** Units of base currency per 1 unit of {@code currency}. The base itself is always 1. */
    @Transactional(readOnly = true)
    public BigDecimal rateToBase(String currency) {
        if (currency == null || currency.equalsIgnoreCase(base())) return BigDecimal.ONE;
        return rates.findById(currency.toUpperCase()).map(ExchangeRate::getRateToBase)
            .orElseThrow(() -> ApiException.badRequest("No exchange rate is set for " + currency + ". Ask an administrator to add one."));
    }

    public static BigDecimal toBase(BigDecimal amount, BigDecimal rate) {
        return amount.multiply(rate).setScale(2, RoundingMode.HALF_UP);
    }

    @Transactional(readOnly = true)
    public List<ExchangeRate> all() { return rates.findAll().stream().sorted(java.util.Comparator.comparing(ExchangeRate::getCurrency)).toList(); }

    @Transactional
    public ExchangeRate setRate(String code, BigDecimal rate, Long userId, Boolean autoUpdate) {
        String c = normalize(code);
        if (c == null) throw ApiException.badRequest("Currency is required");
        if (c.equals(base())) throw ApiException.badRequest(c + " is the base currency; its rate is always 1");
        if (rate == null || rate.signum() <= 0) throw ApiException.badRequest("Rate must be greater than zero");
        ExchangeRate r = rates.findById(c).orElseGet(() -> { var n = new ExchangeRate(); n.setCurrency(c); return n; });
        r.setRateToBase(rate.setScale(8, RoundingMode.HALF_UP)); r.setUpdatedAt(java.time.Instant.now()); r.setUpdatedBy(userId); r.setSource("MANUAL");
        if (autoUpdate != null) r.setAutoUpdate(autoUpdate);
        return rates.save(r);
    }

    @Transactional
    public void remove(String code) {
        String c = normalize(code);
        if (c != null && rates.existsById(c)) rates.deleteById(c);
    }
}
