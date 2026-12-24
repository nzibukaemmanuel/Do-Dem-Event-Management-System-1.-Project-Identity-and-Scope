package com.dodem.payments.provider;

import static com.dodem.payments.provider.GatewayHttp.headers;

import com.dodem.common.ApiException;
import com.dodem.payments.PaymentStatus;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * Card payments through hosted Stripe Checkout, so card data never touches this server.
 * Enabled by STRIPE_SECRET_KEY. The customer is redirected; status is confirmed by reading the session back.
 */
@Component
class CardProvider implements PaymentProvider {
    private static final Set<String> ZERO_DECIMAL = Set.of("BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF");
    private final String baseUrl, secretKey, publicUrl;
    private final GatewayHttp http = new GatewayHttp("Card payments");

    CardProvider(@Value("${dodem.gateways.stripe.base-url:https://api.stripe.com}") String baseUrl,
                 @Value("${dodem.gateways.stripe.secret-key:}") String secretKey,
                 @Value("${dodem.gateways.public-url:http://localhost}") String publicUrl) {
        this.baseUrl = baseUrl.replaceAll("/+$", ""); this.secretKey = secretKey; this.publicUrl = publicUrl.replaceAll("/+$", "");
    }

    @Override public String id() { return "card"; }
    @Override public String label() { return "Card payment"; }
    @Override public boolean configured() { return !secretKey.isBlank(); }

    @Override
    public Initiation initiate(String reference, BigDecimal amount, String currency, String method, String phone) {
        Map<String, String> f = new LinkedHashMap<>();
        f.put("mode", "payment");
        f.put("client_reference_id", reference);
        f.put("success_url", publicUrl + "/checkout/" + reference + "?paid=1");
        f.put("cancel_url", publicUrl + "/checkout/" + reference + "?cancelled=1");
        f.put("line_items[0][quantity]", "1");
        f.put("line_items[0][price_data][currency]", currency.toLowerCase());
        f.put("line_items[0][price_data][unit_amount]", String.valueOf(minorUnits(amount, currency)));
        f.put("line_items[0][price_data][product_data][name]", "Do-Dem tickets " + reference);
        var r = http.postForm(baseUrl + "/v1/checkout/sessions", auth(headers("Idempotency-Key", "dodem-" + reference + "-" + System.nanoTime())), f);
        if (!r.ok() || !r.body().hasNonNull("id") || !r.body().hasNonNull("url")) throw http.failure("checkout session", r);
        return new Initiation(r.body().get("id").asString(), "You will be redirected to a secure card payment page.", r.body().get("url").asString());
    }

    @Override
    public Verification verify(String providerRef) {
        var r = http.get(baseUrl + "/v1/checkout/sessions/" + providerRef, auth(headers()));
        if (r.status() == 404) return new Verification(PaymentStatus.FAILED, null);
        if (!r.ok()) throw http.failure("status check", r);
        JsonNode b = r.body();
        String currency = b.path("currency").asString("usd").toUpperCase();
        BigDecimal amount = b.hasNonNull("amount_total") ? fromMinor(b.get("amount_total").asLong(), currency) : null;
        PaymentStatus status = "paid".equals(b.path("payment_status").asString(""))
            ? PaymentStatus.SUCCESSFUL
            : "expired".equals(b.path("status").asString("")) ? PaymentStatus.FAILED : PaymentStatus.PENDING;
        return new Verification(status, amount);
    }

    @Override
    public void refund(String providerRef, BigDecimal amount) {
        var s = http.get(baseUrl + "/v1/checkout/sessions/" + providerRef, auth(headers()));
        if (!s.ok()) throw http.failure("refund lookup", s);
        String intent = s.body().path("payment_intent").asString("");
        if (intent.isBlank()) throw ApiException.conflict("This card payment was never completed, so there is nothing to refund");
        String currency = s.body().path("currency").asString("usd").toUpperCase();
        var r = http.postForm(baseUrl + "/v1/refunds", auth(headers("Idempotency-Key", "dodem-refund-" + providerRef + "-" + amount.toPlainString())),
            Map.of("payment_intent", intent, "amount", String.valueOf(minorUnits(amount, currency))));
        if (!r.ok()) throw http.failure("refund", r);
    }

    static long minorUnits(BigDecimal amount, String currency) {
        int scale = ZERO_DECIMAL.contains(currency.toUpperCase()) ? 0 : 2;
        return amount.setScale(scale, RoundingMode.HALF_UP).movePointRight(scale).longValueExact();
    }

    static BigDecimal fromMinor(long minor, String currency) {
        return BigDecimal.valueOf(minor, ZERO_DECIMAL.contains(currency.toUpperCase()) ? 0 : 2);
    }

    private Map<String, String> auth(Map<String, String> extra) {
        Map<String, String> h = new LinkedHashMap<>(extra);
        h.put("Authorization", "Bearer " + secretKey);
        return h;
    }
}
