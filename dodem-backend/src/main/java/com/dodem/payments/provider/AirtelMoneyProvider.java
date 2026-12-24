package com.dodem.payments.provider;

import static com.dodem.payments.provider.GatewayHttp.headers;

import com.dodem.common.ApiException;
import com.dodem.payments.PaymentStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/** Airtel Money Open API (USSD push collections). Enabled by AIRTEL_CLIENT_ID and AIRTEL_CLIENT_SECRET. */
@Component
class AirtelMoneyProvider implements PaymentProvider {
    private final String baseUrl, clientId, clientSecret, country;
    private final GatewayHttp http = new GatewayHttp("Airtel Money");
    private volatile String token;
    private volatile Instant tokenExpiry = Instant.EPOCH;

    AirtelMoneyProvider(@Value("${dodem.gateways.airtel.base-url:https://openapiuat.airtel.africa}") String baseUrl,
                        @Value("${dodem.gateways.airtel.client-id:}") String clientId,
                        @Value("${dodem.gateways.airtel.client-secret:}") String clientSecret,
                        @Value("${dodem.gateways.airtel.country:GH}") String country) {
        this.baseUrl = baseUrl.replaceAll("/+$", ""); this.clientId = clientId; this.clientSecret = clientSecret; this.country = country;
    }

    @Override public String id() { return "airtel-money"; }
    @Override public String label() { return "Airtel Money"; }
    @Override public boolean configured() { return !clientId.isBlank() && !clientSecret.isBlank(); }

    @Override
    public Initiation initiate(String reference, BigDecimal amount, String currency, String method, String phone) {
        if (phone == null || phone.isBlank()) throw ApiException.badRequest("An Airtel Money phone number is required");
        String txId = "DD" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        var body = Map.of("reference", reference,
            "subscriber", Map.of("country", country, "currency", currency, "msisdn", national(phone)),
            "transaction", Map.of("amount", amount.stripTrailingZeros().toPlainString(), "country", country, "currency", currency, "id", txId));
        var r = http.postJson(baseUrl + "/merchant/v2/payments/", auth(currency), body);
        if (!r.ok() || !"true".equals(r.body().path("status").path("success").asString(""))) throw http.failure("payment request", r);
        return new Initiation(txId, "Approve the Airtel Money prompt on " + phone + " to complete your purchase.", null);
    }

    @Override
    public Verification verify(String providerRef) {
        var r = http.get(baseUrl + "/standard/v1/payments/" + providerRef, auth(null));
        if (r.status() == 404) return new Verification(PaymentStatus.FAILED, null);
        if (!r.ok()) throw http.failure("status check", r);
        JsonNode tx = r.body().path("data").path("transaction");
        return new Verification(switch (tx.path("status").asString("")) {
            case "TS" -> PaymentStatus.SUCCESSFUL;
            case "TF", "TE" -> PaymentStatus.FAILED;
            default -> PaymentStatus.PENDING;   // TIP (in progress) and TA (ambiguous) stay pending until resolved
        }, null);
    }

    @Override
    public void refund(String providerRef, BigDecimal amount) {
        var status = http.get(baseUrl + "/standard/v1/payments/" + providerRef, auth(null));
        if (!status.ok()) throw http.failure("refund lookup", status);
        String airtelId = status.body().path("data").path("transaction").path("airtel_money_id").asString("");
        if (airtelId.isBlank()) throw ApiException.conflict("Airtel has no completed transaction to refund");
        var r = http.postJson(baseUrl + "/standard/v1/payments/refund", auth(null), Map.of("transaction", Map.of("airtel_money_id", airtelId)));
        if (!r.ok() || !"true".equals(r.body().path("status").path("success").asString(""))) throw http.failure("refund", r);
    }

    private static String national(String phone) { return phone.replaceAll("[^0-9]", "").replaceFirst("^0+", ""); }

    private Map<String, String> auth(String currency) {
        Map<String, String> h = new java.util.LinkedHashMap<>(headers("Authorization", "Bearer " + accessToken(), "X-Country", country));
        if (currency != null) h.put("X-Currency", currency);
        return h;
    }

    private synchronized String accessToken() {
        if (token != null && Instant.now().isBefore(tokenExpiry)) return token;
        var r = http.postJson(baseUrl + "/auth/oauth2/token", headers(),
            Map.of("client_id", clientId, "client_secret", clientSecret, "grant_type", "client_credentials"));
        if (!r.ok() || !r.body().hasNonNull("access_token")) throw http.failure("authentication", r);
        token = r.body().get("access_token").asString();
        tokenExpiry = Instant.now().plusSeconds(Math.max(60, r.body().path("expires_in").asLong(180) - 30));
        return token;
    }
}
