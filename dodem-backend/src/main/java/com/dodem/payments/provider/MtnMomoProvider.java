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
    private final String baseUrl, subscriptionKey, apiUser, apiKey, targetEnv, disbSubscriptionKey, disbApiUser, disbApiKey;
    private final GatewayHttp http = new GatewayHttp("MTN Mobile Money");
    private final Map<String, String> tokens = new java.util.concurrent.ConcurrentHashMap<>();
    private final Map<String, Instant> tokenExpiries = new java.util.concurrent.ConcurrentHashMap<>();

    MtnMomoProvider(@Value("${dodem.gateways.momo.base-url:https://sandbox.momodeveloper.mtn.com}") String baseUrl,
                    @Value("${dodem.gateways.momo.subscription-key:}") String subscriptionKey,
                    @Value("${dodem.gateways.momo.api-user:}") String apiUser,
                    @Value("${dodem.gateways.momo.api-key:}") String apiKey,
                    @Value("${dodem.gateways.momo.target-environment:sandbox}") String targetEnv,
                    @Value("${dodem.gateways.momo.disbursement-subscription-key:}") String disbSubscriptionKey,
                    @Value("${dodem.gateways.momo.disbursement-api-user:}") String disbApiUser,
                    @Value("${dodem.gateways.momo.disbursement-api-key:}") String disbApiKey) {
        this.baseUrl = baseUrl.replaceAll("/+$", ""); this.subscriptionKey = subscriptionKey;
        this.apiUser = apiUser; this.apiKey = apiKey; this.targetEnv = targetEnv;
        this.disbSubscriptionKey = disbSubscriptionKey; this.disbApiUser = disbApiUser; this.disbApiKey = disbApiKey;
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

    private boolean refundsConfigured() { return !disbSubscriptionKey.isBlank() && !disbApiUser.isBlank() && !disbApiKey.isBlank(); }

    /**
     * Refunds go through the separate Disbursement product (refund of a collection). They are asynchronous at MTN, so the call is
     * made idempotent: the refund reference is derived from the payment and amount, a retry never creates a second refund, and
     * the outcome is read back. A refund still pending after a short wait is reported as such and is NOT recorded as done.
     */
    @Override public void refund(String providerRef, BigDecimal amount) {
        if (!refundsConfigured())
            throw ApiException.unavailable("MTN MoMo refunds are not automated here (no Disbursement credentials): refund this payment from the MoMo portal, then retry");
        var original = http.get(baseUrl + "/collection/v1_0/requesttopay/" + providerRef, auth(headers()));
        if (!original.ok()) throw http.failure("refund lookup", original);
        if (!"SUCCESSFUL".equals(original.body().path("status").asString("")))
            throw ApiException.conflict("MTN MoMo has no completed payment to refund");
        String currency = original.body().path("currency").asString("");
        String amountText = amount.stripTrailingZeros().toPlainString();
        String refundRef = UUID.nameUUIDFromBytes(("refund|" + providerRef + "|" + amountText).getBytes(StandardCharsets.UTF_8)).toString();

        var created = http.postJson(baseUrl + "/disbursement/v2_0/refund", disbAuth(headers("X-Reference-Id", refundRef)),
            Map.of("amount", amountText, "currency", currency, "externalId", refundRef, "payerMessage", "Do-Dem refund", "payeeNote", "Refund",
                "referenceIdToRefund", providerRef));
        if (created.status() != 202 && created.status() != 409) throw http.failure("refund request", created);   // 409: this exact refund was already requested

        for (int i = 0; i < REFUND_POLLS; i++) {
            var st = http.get(baseUrl + "/disbursement/v1_0/refund/" + refundRef, disbAuth(headers()));
            if (!st.ok()) throw http.failure("refund status check", st);
            switch (st.body().path("status").asString("")) {
                case "SUCCESSFUL" -> { return; }
                case "FAILED", "REJECTED", "TIMEOUT" -> throw ApiException.conflict("MTN MoMo declined the refund: " + st.body().path("reason").asString("no reason given"));
                default -> sleep(REFUND_POLL_MS);
            }
        }
        throw ApiException.conflict("The MTN MoMo refund is still pending. It has not been recorded; retry in a few minutes to confirm it");
    }

    static final int REFUND_POLLS = 5;
    static final long REFUND_POLL_MS = 1500;
    private static void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }

    private Map<String, String> disbAuth(Map<String, String> extra) {
        Map<String, String> h = new java.util.LinkedHashMap<>(extra);
        h.put("Authorization", "Bearer " + accessToken("disbursement", disbApiUser, disbApiKey, disbSubscriptionKey));
        h.put("X-Target-Environment", targetEnv);
        h.put("Ocp-Apim-Subscription-Key", disbSubscriptionKey);
        return h;
    }

    private Map<String, String> auth(Map<String, String> extra) {
        Map<String, String> h = new java.util.LinkedHashMap<>(extra);
        h.put("Authorization", "Bearer " + accessToken("collection", apiUser, apiKey, subscriptionKey));
        h.put("X-Target-Environment", targetEnv);
        h.put("Ocp-Apim-Subscription-Key", subscriptionKey);
        return h;
    }

    private synchronized String accessToken(String product, String user, String key, String subKey) {
        Instant exp = tokenExpiries.get(product);
        if (tokens.containsKey(product) && exp != null && Instant.now().isBefore(exp)) return tokens.get(product);
        String basic = Base64.getEncoder().encodeToString((user + ":" + key).getBytes(StandardCharsets.UTF_8));
        var r = http.postJson(baseUrl + "/" + product + "/token/", headers("Authorization", "Basic " + basic, "Ocp-Apim-Subscription-Key", subKey), Map.of());
        if (!r.ok() || !r.body().hasNonNull("access_token")) throw http.failure("authentication", r);
        tokens.put(product, r.body().get("access_token").asString());
        tokenExpiries.put(product, Instant.now().plusSeconds(Math.max(60, r.body().path("expires_in").asLong(3600) - 60)));
        return tokens.get(product);
    }
}
