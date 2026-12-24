package com.dodem.payments.provider;

import static com.dodem.payments.provider.GatewayHttp.headers;

import com.dodem.common.ApiException;
import com.dodem.payments.PaymentStatus;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * MTN MoMo Collection API (request-to-pay). Authoritative status comes from GET requesttopay/{id}.
 * Enabled by setting MOMO_SUBSCRIPTION_KEY, MOMO_API_USER and MOMO_API_KEY.
 */
@Component
class MtnMomoProvider implements PaymentProvider {
    private final String baseUrl, subscriptionKey, apiUser, apiKey, targetEnv;
    private final GatewayHttp http = new GatewayHttp("MTN Mobile Money");
    private volatile String token;
    private volatile Instant tokenExpiry = Instant.EPOCH;

    MtnMomoProvider(@Value("${dodem.gateways.momo.base-url:https://sandbox.momodeveloper.mtn.com}") String baseUrl,
                    @Value("${dodem.gateways.momo.subscription-key:}") String subscriptionKey,
                    @Value("${dodem.gateways.momo.api-user:}") String apiUser,
                    @Value("${dodem.gateways.momo.api-key:}") String apiKey,
                    @Value("${dodem.gateways.momo.target-environment:sandbox}") String targetEnv) {
        this.baseUrl = baseUrl.replaceAll("/+$", ""); this.subscriptionKey = subscriptionKey;
        this.apiUser = apiUser; this.apiKey = apiKey; this.targetEnv = targetEnv;
    }

    @Override public String id() { return "mtn-momo"; }
    @Override public String label() { return "MTN Mobile Money"; }
    @Override public boolean configured() { return !subscriptionKey.isBlank() && !apiUser.isBlank() && !apiKey.isBlank(); }

    @Override
    public Initiation initiate(String reference, BigDecimal amount, String currency, String method, String phone) {
        if (phone == null || phone.isBlank()) throw ApiException.badRequest("A mobile money phone number is required");
        String ref = UUID.randomUUID().toString();
        var body = Map.of("amount", amount.stripTrailingZeros().toPlainString(), "currency", currency, "externalId", reference,
            "payer", Map.of("partyIdType", "MSISDN", "partyId", phone.replaceAll("[^0-9]", "")),
            "payerMessage", "Do-Dem tickets " + reference, "payeeNote", reference);
        var r = http.postJson(baseUrl + "/collection/v1_0/requesttopay", auth(headers("X-Reference-Id", ref)), body);
        if (r.status() != 202) throw http.failure("payment request", r);
        return new Initiation(ref, "Approve the payment prompt sent to " + phone + " to complete your purchase.", null);
    }

    @Override
    public Verification verify(String providerRef) {
        var r = http.get(baseUrl + "/collection/v1_0/requesttopay/" + providerRef, auth(headers()));
        if (r.status() == 404) return new Verification(PaymentStatus.FAILED, null);
        if (!r.ok()) throw http.failure("status check", r);
        JsonNode b = r.body();
        BigDecimal amount = b.hasNonNull("amount") ? new BigDecimal(b.get("amount").asString()) : null;
        return new Verification(switch (b.path("status").asString("")) {
            case "SUCCESSFUL" -> PaymentStatus.SUCCESSFUL;
            case "FAILED", "REJECTED", "TIMEOUT" -> PaymentStatus.FAILED;
            default -> PaymentStatus.PENDING;
        }, amount);
    }

    /** The Collection product has no refund call; refunds need the separate Disbursement product. */
    @Override public void refund(String providerRef, BigDecimal amount) {
        throw ApiException.unavailable("MTN MoMo refunds are not automated: refund this payment from the MoMo portal, then retry");
    }

    private Map<String, String> auth(Map<String, String> extra) {
        Map<String, String> h = new java.util.LinkedHashMap<>(extra);
        h.put("Authorization", "Bearer " + accessToken());
        h.put("X-Target-Environment", targetEnv);
        h.put("Ocp-Apim-Subscription-Key", subscriptionKey);
        return h;
    }

    private synchronized String accessToken() {
        if (token != null && Instant.now().isBefore(tokenExpiry)) return token;
        String basic = Base64.getEncoder().encodeToString((apiUser + ":" + apiKey).getBytes(StandardCharsets.UTF_8));
        var r = http.postJson(baseUrl + "/collection/token/", headers("Authorization", "Basic " + basic, "Ocp-Apim-Subscription-Key", subscriptionKey), Map.of());
        if (!r.ok() || !r.body().hasNonNull("access_token")) throw http.failure("authentication", r);
        token = r.body().get("access_token").asString();
        tokenExpiry = Instant.now().plusSeconds(Math.max(60, r.body().path("expires_in").asLong(3600) - 60));
        return token;
    }
}
