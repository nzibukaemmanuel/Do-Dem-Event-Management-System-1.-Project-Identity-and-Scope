package com.dodem.payments.provider;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dodem.common.ApiException;
import com.dodem.payments.PaymentStatus;
import java.math.BigDecimal;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class CardProviderTest {
    private CardProvider provider(MockGateway gw) { return new CardProvider(gw.url(), "sk_test_x", "https://dodem.example"); }
    private static String decoded(String body) { return URLDecoder.decode(body, StandardCharsets.UTF_8); }

    @Test void configuredOnlyWithKey() {
        assertThat(new CardProvider("http://x", "", "http://y").configured()).isFalse();
        assertThat(new CardProvider("http://x", "sk", "http://y").configured()).isTrue();
    }

    @Test void minorUnitsRespectCurrencyExponent() {
        assertThat(CardProvider.minorUnits(new BigDecimal("12.34"), "USD")).isEqualTo(1234);
        assertThat(CardProvider.minorUnits(new BigDecimal("12.345"), "GHS")).isEqualTo(1235);
        assertThat(CardProvider.minorUnits(new BigDecimal("5000"), "UGX")).isEqualTo(5000);
        assertThat(CardProvider.fromMinor(1234, "USD")).isEqualByComparingTo("12.34");
        assertThat(CardProvider.fromMinor(5000, "RWF")).isEqualByComparingTo("5000");
    }

    @Test void initiateCreatesCheckoutSessionAndReturnsRedirect() throws Exception {
        try (var gw = new MockGateway().on("POST /v1/checkout/sessions", 200, "{\"id\":\"cs_1\",\"url\":\"https://pay.example/cs_1\"}")) {
            var init = provider(gw).initiate("BK-7", new BigDecimal("30.00"), "USD", "CARD", null);
            assertThat(init.providerRef()).isEqualTo("cs_1");
            assertThat(init.redirectUrl()).isEqualTo("https://pay.example/cs_1");
            var call = gw.last();
            assertThat(call.headers().get("authorization")).isEqualTo("Bearer sk_test_x");
            String b = decoded(call.body());
            assertThat(b).contains("line_items[0][price_data][unit_amount]=3000").contains("price_data][currency]=usd")
                .contains("client_reference_id=BK-7").contains("success_url=https://dodem.example/checkout/BK-7?paid=1");
        }
    }

    @Test void initiateFailureIsAnError() throws Exception {
        try (var gw = new MockGateway().on("POST /v1/checkout/sessions", 401, "{\"error\":{}}")) {
            assertThatThrownBy(() -> provider(gw).initiate("BK", BigDecimal.TEN, "USD", "CARD", null)).isInstanceOf(ApiException.class);
        }
    }

    @Test void verifyOnlyPaidSessionsAreSuccessful() throws Exception {
        try (var gw = new MockGateway()
            .on("GET /v1/checkout/sessions/paid", 200, "{\"payment_status\":\"paid\",\"status\":\"complete\",\"amount_total\":3000,\"currency\":\"usd\"}")
            .on("GET /v1/checkout/sessions/open", 200, "{\"payment_status\":\"unpaid\",\"status\":\"open\",\"amount_total\":3000,\"currency\":\"usd\"}")
            .on("GET /v1/checkout/sessions/gone", 200, "{\"payment_status\":\"unpaid\",\"status\":\"expired\",\"amount_total\":3000,\"currency\":\"usd\"}")) {
            var p = provider(gw);
            var paid = p.verify("paid");
            assertThat(paid.status()).isEqualTo(PaymentStatus.SUCCESSFUL);
            assertThat(paid.amount()).isEqualByComparingTo("30.00");
            assertThat(p.verify("open").status()).isEqualTo(PaymentStatus.PENDING);
            assertThat(p.verify("gone").status()).isEqualTo(PaymentStatus.FAILED);
        }
    }

    @Test void refundTargetsThePaymentIntentWithMinorUnits() throws Exception {
        try (var gw = new MockGateway()
            .on("GET /v1/checkout/sessions/cs_9", 200, "{\"payment_intent\":\"pi_9\",\"currency\":\"usd\"}")
            .on("POST /v1/refunds", 200, "{\"id\":\"re_1\"}")) {
            provider(gw).refund("cs_9", new BigDecimal("12.50"));
            String b = decoded(gw.find("POST", "/v1/refunds").body());
            assertThat(b).contains("payment_intent=pi_9").contains("amount=1250");
        }
    }

    @Test void refundOfUnpaidSessionIsRejected() throws Exception {
        try (var gw = new MockGateway().on("GET /v1/checkout/sessions/cs_0", 200, "{\"currency\":\"usd\"}")) {
            assertThatThrownBy(() -> provider(gw).refund("cs_0", BigDecimal.ONE)).isInstanceOf(ApiException.class);
        }
    }
}
