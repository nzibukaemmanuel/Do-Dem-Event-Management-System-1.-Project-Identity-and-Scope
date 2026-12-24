package com.dodem.payments.provider;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dodem.common.ApiException;
import com.dodem.payments.PaymentStatus;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class MtnMomoProviderTest {
    private MtnMomoProvider provider(MockGateway gw) { return new MtnMomoProvider(gw.url(), "sub-key", "user", "key", "sandbox"); }
    private MockGateway gateway() throws Exception {
        return new MockGateway().on("POST /collection/token/", 200, "{\"access_token\":\"tok\",\"expires_in\":3600}");
    }

    @Test void notConfiguredWithoutCredentials() {
        assertThat(new MtnMomoProvider("http://x", "", "", "", "sandbox").configured()).isFalse();
        assertThat(new MtnMomoProvider("http://x", "a", "b", "c", "sandbox").configured()).isTrue();
    }

    @Test void initiateSendsRequestToPayWithAuthAndNormalisedPhone() throws Exception {
        try (var gw = gateway()) {
            String[] refHolder = new String[1];
            gw.on("POST /collection/v1_0/requesttopay", 202, "");
            var init = provider(gw).initiate("BK-1", new BigDecimal("25.50"), "EUR", "MOMO", "+233 24 123 4567");
            var call = gw.find("POST", "/collection/v1_0/requesttopay");
            assertThat(call.headers().get("authorization")).isEqualTo("Bearer tok");
            assertThat(call.headers().get("x-reference-id")).isEqualTo(init.providerRef());
            assertThat(call.headers().get("ocp-apim-subscription-key")).isEqualTo("sub-key");
            assertThat(call.body()).contains("\"partyId\":\"233241234567\"").contains("\"amount\":\"25.5\"").contains("\"externalId\":\"BK-1\"");
            assertThat(gw.find("POST", "/collection/token/").headers().get("authorization")).startsWith("Basic ");
        }
    }

    @Test void initiateRejectedByGatewayIsAnError() throws Exception {
        try (var gw = gateway()) {
            gw.on("POST /collection/v1_0/requesttopay", 500, "{}");
            assertThatThrownBy(() -> provider(gw).initiate("BK-1", BigDecimal.TEN, "EUR", "MOMO", "233241234567"))
                .isInstanceOf(ApiException.class).hasMessageContaining("rejected");
        }
    }

    @Test void initiateRequiresPhone() throws Exception {
        try (var gw = gateway()) {
            assertThatThrownBy(() -> provider(gw).initiate("BK-1", BigDecimal.TEN, "EUR", "MOMO", " ")).isInstanceOf(ApiException.class);
        }
    }

    @Test void verifyMapsStatuses() throws Exception {
        try (var gw = gateway()) {
            gw.on("GET /collection/v1_0/requesttopay/ok", 200, "{\"status\":\"SUCCESSFUL\",\"amount\":\"25.50\"}")
              .on("GET /collection/v1_0/requesttopay/bad", 200, "{\"status\":\"FAILED\"}")
              .on("GET /collection/v1_0/requesttopay/wait", 200, "{\"status\":\"PENDING\"}");
            var p = provider(gw);
            var ok = p.verify("ok");
            assertThat(ok.status()).isEqualTo(PaymentStatus.SUCCESSFUL);
            assertThat(ok.amount()).isEqualByComparingTo("25.50");
            assertThat(p.verify("bad").status()).isEqualTo(PaymentStatus.FAILED);
            assertThat(p.verify("wait").status()).isEqualTo(PaymentStatus.PENDING);
            assertThat(p.verify("missing").status()).isEqualTo(PaymentStatus.FAILED);
        }
    }

    @Test void gatewayOutageIsNeverTreatedAsPaid() throws Exception {
        try (var gw = gateway()) {
            gw.on("GET /collection/v1_0/requesttopay/x", 503, "{}");
            assertThatThrownBy(() -> provider(gw).verify("x")).isInstanceOf(ApiException.class);
        }
    }

    @Test void tokenIsCached() throws Exception {
        try (var gw = gateway()) {
            gw.on("GET /collection/v1_0/requesttopay/a", 200, "{\"status\":\"PENDING\"}");
            var p = provider(gw);
            p.verify("a"); p.verify("a");
            assertThat(gw.calls.stream().filter(c -> c.path().equals("/collection/token/")).count()).isEqualTo(1);
        }
    }

    @Test void refundIsHonestlyUnavailable() throws Exception {
        try (var gw = gateway()) {
            assertThatThrownBy(() -> provider(gw).refund("a", BigDecimal.ONE)).isInstanceOf(ApiException.class).hasMessageContaining("portal");
        }
    }
}
