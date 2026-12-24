package com.dodem.currency;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sun.net.httpserver.HttpServer;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class RateFeedTest {
    private HttpServer server;
    private final ExchangeRateRepository repo = mock(ExchangeRateRepository.class);
    private final CurrencyService currencies = mock(CurrencyService.class);

    @AfterEach void stop() { if (server != null) server.stop(0); }

    private String serve(int status, String body) throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            byte[] b = body.getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(status, b.length); ex.getResponseBody().write(b); ex.close();
        });
        server.start();
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/latest/{base}";
    }

    private ExchangeRate row(String code, String rate, boolean auto) {
        var r = new ExchangeRate(); r.setCurrency(code); r.setRateToBase(new BigDecimal(rate)); r.setAutoUpdate(auto); return r;
    }

    @Test void updatesOnlyAutomaticCurrenciesAndInvertsTheProviderQuote() throws Exception {
        String url = serve(200, "{\"result\":\"success\",\"rates\":{\"EUR\":0.5,\"JPY\":150}}");
        var eur = row("EUR", "9.99", true); var jpy = row("JPY", "0.5", false); var gbp = row("GBP", "1.3", true);
        when(currencies.base()).thenReturn("USD");
        when(repo.findAll()).thenReturn(List.of(eur, jpy, gbp));
        var result = new RateFeed(repo, currencies, true, url).refresh();

        assertThat(result.updated()).isEqualTo(1);                       // EUR
        assertThat(result.skipped()).isEqualTo(1);                       // GBP not quoted by the provider
        assertThat(eur.getRateToBase()).isEqualByComparingTo("2");       // 1 USD = 0.5 EUR  =>  1 EUR = 2 USD
        assertThat(eur.getSource()).isEqualTo("FEED");
        assertThat(jpy.getRateToBase()).isEqualByComparingTo("0.5");     // manual: untouched
        assertThat(gbp.getRateToBase()).isEqualByComparingTo("1.3");
        verify(repo).save(eur); verify(repo, never()).save(jpy);
    }

    @Test void providerErrorChangesNothing() throws Exception {
        String url = serve(500, "{}");
        var eur = row("EUR", "9.99", true);
        when(currencies.base()).thenReturn("USD");
        when(repo.findAll()).thenReturn(List.of(eur));
        var result = new RateFeed(repo, currencies, true, url).refresh();
        assertThat(result.updated()).isZero();
        assertThat(result.message()).contains("HTTP 500");
        assertThat(eur.getRateToBase()).isEqualByComparingTo("9.99");
        verify(repo, never()).save(any());
    }

    @Test void garbageOrFailureBodiesAreRejected() throws Exception {
        String url = serve(200, "{\"result\":\"error\"}");
        var eur = row("EUR", "9.99", true);
        when(currencies.base()).thenReturn("USD");
        when(repo.findAll()).thenReturn(List.of(eur));
        assertThat(new RateFeed(repo, currencies, true, url).refresh().updated()).isZero();
        assertThat(eur.getRateToBase()).isEqualByComparingTo("9.99");
    }

    @Test void nonsenseQuotesAreSkippedNotApplied() throws Exception {
        String url = serve(200, "{\"result\":\"success\",\"rates\":{\"EUR\":0}}");
        var eur = row("EUR", "9.99", true);
        when(currencies.base()).thenReturn("USD");
        when(repo.findAll()).thenReturn(List.of(eur));
        var r = new RateFeed(repo, currencies, true, url).refresh();
        assertThat(r.skipped()).isEqualTo(1);
        assertThat(eur.getRateToBase()).isEqualByComparingTo("9.99");
    }

    @Test void nothingToDoWhenNoCurrencyIsAutomatic() {
        when(repo.findAll()).thenReturn(List.of(row("EUR", "2", false)));
        assertThat(new RateFeed(repo, currencies, true, "http://invalid/{base}").refresh().message()).contains("No currency");
    }

    @Test void aManualEditSwitchesTheSourceBackToManual() {
        var r = row("EUR", "2", true); r.setSource("FEED");
        var repo2 = mock(ExchangeRateRepository.class);
        when(repo2.findById("EUR")).thenReturn(java.util.Optional.of(r));
        when(repo2.save(any(ExchangeRate.class))).thenAnswer(i -> i.getArgument(0));
        var svc = new CurrencyService(repo2, new com.dodem.config.AppProperties(null,
            new com.dodem.config.AppProperties.Booking(java.time.Duration.ofMinutes(1), BigDecimal.ZERO, BigDecimal.ZERO, java.time.Duration.ofHours(1), "USD"), null, null, null));
        var saved = svc.setRate("EUR", new BigDecimal("3"), 1L, false);
        assertThat(saved.getSource()).isEqualTo("MANUAL");
        assertThat(saved.isAutoUpdate()).isFalse();
    }
}
