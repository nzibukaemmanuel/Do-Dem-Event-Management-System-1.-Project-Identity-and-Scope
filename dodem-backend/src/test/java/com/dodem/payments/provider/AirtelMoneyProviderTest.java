package com.dodem.payments.provider;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dodem.common.ApiException;
import com.dodem.payments.PaymentStatus;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class AirtelMoneyProviderTest {
    private AirtelMoneyProvider provider(MockGateway gw) { return new AirtelMoneyProvider(gw.url(), "cid", "secret", "GH"); }
    private MockGateway gateway() throws Exception {
        return new MockGateway().on("POST /auth/oauth2/token", 200, "{\"access_token\":\"atok\",\"expires_in\":180}");
    }

    @Test void configuredOnlyWithCredentials() {
        assertThat(new AirtelMoneyProvider("http://x", "", "", "GH").configured()).isFalse();
        assertThat(new AirtelMoneyProvider("http://x", "a", "b", "GH").configured()).isTrue();
    }

    @Test void initiatePushesUssdWithCountryHeadersAndLocalMsisdn() throws Exception {
        try (var gw = gateway()) {
            gw.on("POST /merchant/v2/payments/", 200, "{\"status\":{\"success\":true}}");
            var init = provider(gw).initiate("BK-9", new BigDecimal("40.00"), "GHS", "AIRTEL", "+233 20 111 2222");
            var call = gw.find("POST", "/merchant/v2/payments/");
            assertThat(call.headers().get("authorization")).isEqualTo("Bearer atok");
            assertThat(call.headers().get("x-country")).isEqualTo("GH");
            assertThat(call.headers().get("x-currency")).isEqualTo("GHS");
            assertThat(call.body()).contains("\"msisdn\":\"233201112222\"").contains("\"id\":\"" + init.providerRef() + "\"");
        }
    }

    @Test void initiateWithSuccessFalseFails() throws Exception {
        try (var gw = gateway()) {
            gw.on("POST /merchant/v2/payments/", 200, "{\"status\":{\"success\":false}}");
            assertThatThrownBy(() -> provider(gw).initiate("BK", BigDecimal.TEN, "GHS", "AIRTEL", "0201112222")).isInstanceOf(ApiException.class);
        }
    }

    @Test void verifyMapsTransactionStatus() throws Exception {
        try (var gw = gateway()) {
            gw.on("GET /standard/v1/payments/s", 200, "{\"data\":{\"transaction\":{\"status\":\"TS\"}}}")
              .on("GET /standard/v1/payments/f", 200, "{\"data\":{\"transaction\":{\"status\":\"TF\"}}}")
              .on("GET /standard/v1/payments/p", 200, "{\"data\":{\"transaction\":{\"status\":\"TIP\"}}}")
              .on("GET /standard/v1/payments/a", 200, "{\"data\":{\"transaction\":{\"status\":\"TA\"}}}");
            var p = provider(gw);
            assertThat(p.verify("s").status()).isEqualTo(PaymentStatus.SUCCESSFUL);
            assertThat(p.verify("f").status()).isEqualTo(PaymentStatus.FAILED);
            assertThat(p.verify("p").status()).isEqualTo(PaymentStatus.PENDING);
            assertThat(p.verify("a").status()).isEqualTo(PaymentStatus.PENDING);
        }
    }

    @Test void refundUsesAirtelMoneyId() throws Exception {
        try (var gw = gateway()) {
            gw.on("GET /standard/v1/payments/t1", 200, "{\"data\":{\"transaction\":{\"status\":\"TS\",\"airtel_money_id\":\"AM123\"}}}")
              .on("POST /standard/v1/payments/refund", 200, "{\"status\":{\"success\":true}}");
            provider(gw).refund("t1", BigDecimal.TEN);
            assertThat(gw.find("POST", "/standard/v1/payments/refund").body()).contains("AM123");
        }
    }

    @Test void refundWithoutCompletedTransactionIsRejected() throws Exception {
        try (var gw = gateway()) {
            gw.on("GET /standard/v1/payments/t2", 200, "{\"data\":{\"transaction\":{\"status\":\"TF\"}}}");
            assertThatThrownBy(() -> provider(gw).refund("t2", BigDecimal.TEN)).isInstanceOf(ApiException.class);
        }
    }
}
