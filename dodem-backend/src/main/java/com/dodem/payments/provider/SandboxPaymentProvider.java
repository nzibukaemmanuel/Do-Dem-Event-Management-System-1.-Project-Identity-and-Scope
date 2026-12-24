package com.dodem.payments.provider;

import com.dodem.common.ApiException;
import com.dodem.config.AppProperties;
import com.dodem.payments.PaymentStatus;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

/**
 * Simulated gateway for development and demos. Gateway-side state lives in Redis, so the app verifies a
 * payment exactly as it would against a real provider. Disable with PAYMENT_SANDBOX=false in production.
 */
@Component
@RequiredArgsConstructor
public class SandboxPaymentProvider implements PaymentProvider {
    private final StringRedisTemplate redis;
    private final AppProperties props;

    @Override public String id() { return "sandbox"; }
    @Override public String label() { return "Sandbox (test payments)"; }
    @Override public boolean configured() { return props.payments().sandboxEnabled(); }

    @Override
    public Initiation initiate(String reference, BigDecimal amount, String currency, String method, String phone) {
        String ref = "SBX-" + UUID.randomUUID();
        redis.opsForValue().set(key(ref), "PENDING|" + amount.toPlainString(), Duration.ofHours(2));
        return new Initiation(ref, "Test mode: approve or decline this payment to simulate the gateway.", null);
    }

    @Override
    public Verification verify(String providerRef) {
        String v = redis.opsForValue().get(key(providerRef));
        if (v == null) return new Verification(PaymentStatus.FAILED, null);
        String[] parts = v.split("\\|");
        BigDecimal amount = new BigDecimal(parts[1]);
        return switch (parts[0]) {
            case "SUCCESS" -> new Verification(PaymentStatus.SUCCESSFUL, amount);
            case "FAILED" -> new Verification(PaymentStatus.FAILED, amount);
            default -> new Verification(PaymentStatus.PENDING, amount);
        };
    }

    @Override public void refund(String providerRef, BigDecimal amount) { /* sandbox refunds always succeed */ }

    /** Simulates the customer finishing the payment on the gateway. */
    public void complete(String providerRef, boolean success) {
        String v = redis.opsForValue().get(key(providerRef));
        if (v == null) throw ApiException.notFound("Sandbox payment");
        String amount = v.split("\\|")[1];
        redis.opsForValue().set(key(providerRef), (success ? "SUCCESS|" : "FAILED|") + amount, Duration.ofHours(2));
    }

    private static String key(String ref) { return "sandbox:payment:" + ref; }
}
