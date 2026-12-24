package com.dodem.currency;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Optional scheduled rate feed. It only touches currencies an admin switched to "automatic"; manual rates are never overwritten.
 * Expects the common "latest rates" shape: {"result":"success","rates":{"EUR":0.92,...}} meaning 1 base = 0.92 EUR.
 * Default source is open.er-api.com (no key). Set RATE_FEED_URL to use another provider with the same JSON shape ({base} is replaced).
 */
@Slf4j
@Component
public class RateFeed {
    public record Result(int updated, int skipped, String message) {}

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private final ExchangeRateRepository rates;
    private final CurrencyService currencies;
    private final boolean enabled;
    private final String urlTemplate;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public RateFeed(ExchangeRateRepository rates, CurrencyService currencies,
                    @Value("${dodem.rates.feed.enabled:false}") boolean enabled,
                    @Value("${dodem.rates.feed.url:https://open.er-api.com/v6/latest/{base}}") String urlTemplate) {
        this.rates = rates; this.currencies = currencies; this.enabled = enabled; this.urlTemplate = urlTemplate;
    }

    public boolean enabled() { return enabled; }

    @Scheduled(cron = "${dodem.rates.feed.cron:0 15 */6 * * *}")
    void scheduled() { if (enabled) refresh(); }

    @Transactional
    public Result refresh() {
        var auto = rates.findAll().stream().filter(ExchangeRate::isAutoUpdate).toList();
        if (auto.isEmpty()) return new Result(0, 0, "No currency is set to update automatically");
        JsonNode body;
        try {
            HttpResponse<String> res = http.send(HttpRequest.newBuilder(URI.create(urlTemplate.replace("{base}", currencies.base())))
                .timeout(Duration.ofSeconds(15)).header("Accept", "application/json").GET().build(), HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() / 100 != 2) return fail("Rate provider answered HTTP " + res.statusCode());
            body = JSON.readTree(res.body());
        } catch (java.io.IOException | RuntimeException e) { return fail("Rate provider unreachable: " + e.getMessage()); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); return fail("Interrupted"); }

        if (!"success".equalsIgnoreCase(body.path("result").asString("success")) || !body.path("rates").isObject()) return fail("Rate provider returned an unexpected response");
        int updated = 0, skipped = 0;
        for (ExchangeRate r : auto) {
            JsonNode perBase = body.path("rates").path(r.getCurrency());
            // 1 base = x units of the currency, so 1 unit of the currency = 1/x base
            BigDecimal x = perBase.isNumber() ? new BigDecimal(perBase.asString()) : null;
            if (x == null || x.signum() <= 0) { skipped++; continue; }
            r.setRateToBase(BigDecimal.ONE.divide(x, MathContext.DECIMAL64).setScale(8, RoundingMode.HALF_UP));
            r.setUpdatedAt(Instant.now()); r.setUpdatedBy(null); r.setSource("FEED");
            rates.save(r); updated++;
        }
        log.info("Exchange rate feed: {} updated, {} skipped", updated, skipped);
        return new Result(updated, skipped, updated + " rate(s) updated" + (skipped > 0 ? ", " + skipped + " not offered by the provider" : ""));
    }

    private Result fail(String msg) { log.warn("Exchange rate feed: {}", msg); return new Result(0, 0, msg); }
}
